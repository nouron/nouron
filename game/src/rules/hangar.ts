// Hangar: ships, missions and their phases in the Sol tick.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import { crc32, reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { advisorId, apAvailable, spendAp, isLocked } from './ap.ts';
import { levelOf, statusValue } from './economy.ts';
import { COMMAND_CENTER, HANGAR } from './ids.ts';
import { investBonus, knowledgeBlocker, type KnowledgeKey, knowledgeLevel } from './knowledge.ts';
import { bringsAll, completeFindFlight, FIND_MISSION, planFindFlight } from './findFlight.ts';
import { yieldFactor } from './training.ts';
import { booked } from './ledger.ts';
import { nexusDelivery, nexusFavour, nexusPrice } from './nexusEffects.ts';

export type Difficulty = 'easy' | 'normal' | 'hard';
type Ship = GameState['ships'][number];
type ShipConfig = (typeof config.ships)[keyof typeof config.ships];

interface Reward {
  loot_table?: Reward[];
  [type: string]: number | number[] | string | Reward[] | undefined;
}

interface Mission {
  ships: string[];
  sol_distance?: number;
  requires: { knowledge?: Partial<Record<KnowledgeKey, number>> } | never[];
  target_type?: string;
  reward: Reward;
  extra_cost?: { organics?: number };
  difficulties: string[];
  /** False: the flight never fails. */
  roll?: boolean;
}

const APRON = 0;
export const MAX_BAY = 3;
/** Ship id -> hangar level its class needs (HangarBays::REQUIRED_LEVEL). */
const REQUIRED_LEVEL = new Map([
  [85, 1],
  [47, 2],
  [37, 3],
]);
const catalog = config.missions.catalog as unknown as Record<string, Mission | undefined>;

function fail(code: string): never {
  throw new RuleError(code);
}

const maxStatus = (): number => config.game.ship_repair.max_status_points;

function shipConfig(shipId: number): [string, ShipConfig] {
  return Object.entries(config.ships).find(([, s]) => s.id === shipId) ?? fail('ship_not_orderable');
}

const hangarLevel = (state: GameState): number =>
  Math.max(0, ...state.buildings.filter((b) => b.buildingId === HANGAR).map((b) => b.level));

const shipInBay = (state: GameState, bay: number): Ship | undefined => state.ships.find((s) => s.bay === bay);

function advisor(state: GameState, key: keyof typeof config.advisors) {
  return state.advisors.find((a) => a.personellId === advisorId(key));
}

function addShip(state: GameState, ship: Omit<Ship, 'id' | 'statusPoints' | 'apSpent'>): void {
  state.ships.push({ id: state.nextShipId++, statusPoints: maxStatus(), apSpent: 0, ...ship });
}

/** The gift drone lands on the apron with the first hangar level, once. */
export function ensureGiftDrone(state: GameState): void {
  if (hangarLevel(state) < 1 || shipInBay(state, APRON)) return;
  addShip(state, {
    shipId: config.ships.drone.id,
    bay: APRON,
    state: 'docked',
    deliverAtTick: state.tick,
    pendingUntilTick: null,
  });
  record(state, 'hangar.gift_drone');
}

/** Builds towards the first free bay, or waits for one. */
function shipOnTheWay(state: GameState, shipId: number, ticks: number): void {
  const occupied = new Set(state.ships.map((s) => s.bay));
  const open = Math.min(hangarLevel(state), MAX_BAY);
  const bay = Array.from({ length: open }, (_, i) => i + 1).find((n) => !occupied.has(n)) ?? null;
  addShip(state, {
    shipId,
    bay,
    state: bay === null ? 'pending' : 'building',
    deliverAtTick: state.tick + ticks,
    pendingUntilTick: bay === null ? state.tick + config.game.hangar.pending_decay_ticks : null,
  });
}

/** The smuggler's ship: free, delivered like an ordered one. */
export function grantFreeShip(state: GameState, shipId: number): void {
  shipOnTheWay(state, shipId, shipConfig(shipId)[1].nexus_delivery_ticks);
}

export function requestShip(state: GameState, a: { shipId: number; nexusCredit: boolean; consulAp: number }): void {
  const [, ship] = shipConfig(a.shipId);
  if (hangarLevel(state) < (REQUIRED_LEVEL.get(a.shipId) ?? 1)) fail('hangar_level_too_low');
  if (!Number.isInteger(a.consulAp) || a.consulAp < 0 || a.consulAp > 20) fail('invalid_consul_ap');
  const consul = advisor(state, 'trader');
  const rank = consul && !isLocked(state, consul) ? consul.rank : 0;
  if (a.consulAp > 0 && rank < 1) fail('consul_required');
  if (a.consulAp > apAvailable(state)) fail('insufficient_ap');

  const discounts: Partial<Record<string, number>> = config.game.hangar.consul_ap_discount;
  const cost = Math.max(0, nexusPrice(state, ship.nexus_cost) - a.consulAp * (discounts[String(rank)] ?? 0));
  if (a.nexusCredit) {
    if (levelOf(state, COMMAND_CENTER) < config.game.hangar.nexus_credit_min_cc_level) fail('nexus_credit_cc_level');
    if (nexusFavour(state, 'delivery') === false) fail('nexus_credit_blocked');
    state.trustEvents.push({ tick: state.tick + 1, type: 'nexus_credit' });
    state.run.nexusDebt += cost;
  } else {
    if (state.resources.credits < cost) fail('insufficient_credits');
    state.resources.credits -= cost;
  }

  shipOnTheWay(state, a.shipId, a.nexusCredit ? 0 : nexusDelivery(state, ship.nexus_delivery_ticks));
  if (a.consulAp > 0) spendAp(state, a.consulAp);
}

export function assignShip(state: GameState, shipId: number, bay: number): void {
  if (bay === APRON) fail('bay_reserved');
  const ship = state.ships.find((s) => s.id === shipId && s.bay === null) ?? fail('ship_not_pending');
  if (bay < 1 || bay > MAX_BAY || hangarLevel(state) < bay) fail('bay_closed');
  if (shipInBay(state, bay)) fail('hangar_occupied');
  ship.bay = bay;
  ship.pendingUntilTick = null;
  // A ship that waited for a bay is only there once its delivery time is over.
  if (ship.deliverAtTick !== null && ship.deliverAtTick > state.tick) ship.state = 'building';
  else ship.state = 'docked';
}

function gateOf(mission: Pick<Mission, 'requires'>): [KnowledgeKey, number] | undefined {
  const gate = Array.isArray(mission.requires) ? undefined : mission.requires.knowledge;
  return (Object.entries(gate ?? {}) as [KnowledgeKey, number][])[0];
}

export function missionAp(state: GameState, distance: number): number {
  const table: Record<string, number> = config.missions.ap_by_distance;
  const base = table[String(distance)] ?? Object.values(table).at(-1) ?? 0;
  const rule = config.knowledge.cartography.mission_ap_reduction;
  const applies = distance >= rule.min_distance && knowledgeLevel(state, 'cartography') >= rule.from_level;
  return Math.max(Math.min(base, config.game.action_min_cost_ap), base - (applies ? rule.ap : 0));
}

export function provisions(
  state: GameState,
  mission: Pick<Mission, 'requires' | 'extra_cost'>,
  distance: number,
): number {
  let perSol = config.missions.organika_per_sol;
  const gate = gateOf(mission);
  if (gate) {
    const above = Math.max(0, knowledgeLevel(state, gate[0]) - gate[1]);
    perSol = Math.max(
      config.missions.organika_floor_per_sol,
      perSol - config.missions.organika_scaling_per_level * above,
    );
  }
  return distance * perSol + (mission.extra_cost?.organics ?? 0);
}

/** Sols a ship is away. Salvage flights have no distance and take one. */
export const flightSols = (distance: number): number => Math.max(1, 2 * distance);

export const returnTick = (m: { dispatchTick: number; solDistance: number }): number =>
  m.dispatchTick + flightSols(m.solDistance);

export function dispatch(
  state: GameState,
  a: { bay: number; missionKey: string; difficulty: Difficulty; researchId?: number; q?: number; r?: number },
): void {
  const mission = catalog[a.missionKey] ?? fail('unknown_mission');
  if (!mission.difficulties.includes(a.difficulty)) fail('invalid_difficulty');
  const ship = shipInBay(state, a.bay) ?? fail('no_ship_in_hangar');
  if (ship.state !== 'docked') fail('ship_not_docked');
  if (hangarLevel(state) < Math.max(REQUIRED_LEVEL.get(ship.shipId) ?? 1, a.bay, 1)) fail('ship_inactive');
  const [key, shipRules] = shipConfig(ship.shipId);
  if (!mission.ships.includes(key)) fail('wrong_ship_type');
  const gate = gateOf(mission);
  if (gate && knowledgeLevel(state, gate[0]) < gate[1]) fail('knowledge_gate');
  const wantsKnowledge = mission.target_type === 'knowledge';
  const knowledgeIds = Object.values(config.knowledge).map((k): number => k.id);
  if (wantsKnowledge && !knowledgeIds.includes(a.researchId ?? 0)) fail('invalid_target');
  // Its AP would lapse.
  if (wantsKnowledge && knowledgeBlocker(state, a.researchId ?? 0) !== null) fail('knowledge_not_selectable');

  const find = mission.target_type === 'find_tile' ? planFindFlight(state, a.q, a.r) : null;

  const distance = mission.sol_distance ?? 0;
  // A ship only starts if it comes home with status points left.
  const wear = Math.round(shipRules.wear_per_sol * flightSols(distance) * 100) / 100;
  if (ship.statusPoints - wear <= 0) fail('ship_too_worn');
  const ap = find?.ap ?? missionAp(state, distance);
  if (apAvailable(state) < ap) fail('no_nav_ap');
  const organics = find?.organics ?? provisions(state, mission, distance);
  if (state.resources.organics < organics) fail('no_organika');

  if (ap > 0) spendAp(state, ap);
  state.resources.organics -= organics;
  // The drone fetches its load and is back at once.
  // A salvage flight never fails and does not use up the promise.
  const { left } = state.cantina.story;
  const sure = left.stranger > 0 && mission.roll !== false;
  if (sure) left.stranger--;
  const atOnce = find !== null && !bringsAll(ship.shipId);
  if (atOnce) ship.statusPoints = statusValue(ship.statusPoints - wear);
  else ship.state = 'dispatched';
  state.missions.push({
    key: a.missionKey,
    bay: a.bay,
    solDistance: distance,
    difficulty: a.difficulty,
    dispatchTick: state.tick,
    recallTick: null,
    state: atOnce ? 'completed' : 'active',
    succeeded: atOnce ? true : null,
    ...(wantsKnowledge ? { researchId: a.researchId } : {}),
    ...(find ? { target: find.target } : {}),
    ...(sure ? { sure } : {}),
  });
  if (!atOnce) return;
  const rewards = completeFindFlight(state, find.target, ship.shipId) ?? {};
  record(state, 'hangar.mission_completed', { mission_key: a.missionKey, rewards });
}

export function recall(state: GameState, bay: number): void {
  const mission = state.missions.find((m) => m.bay === bay && m.state === 'active') ?? fail('no_active_mission');
  mission.state = 'recalled';
  mission.recallTick = state.tick;
  const ship = shipInBay(state, bay);
  if (ship) ship.state = 'docked';
}

export function repairShip(state: GameState, bay: number): void {
  const { ap_per_click: ap, sp_per_click: sp } = config.game.ship_repair;
  if (apAvailable(state) < ap) fail('ap_limit');
  const ship = shipInBay(state, bay);
  if (ship?.state !== 'docked') fail('no_docked_ship');
  if (ship.statusPoints >= maxStatus()) fail('ship_full_status');
  ship.statusPoints = statusValue(Math.min(maxStatus(), ship.statusPoints + sp));
  ship.apSpent += ap;
  spendAp(state, ap);
}

/** First step of the Sol tick: finished ships dock, ships without a bay are dropped. */
export function hangarDeliveries(state: GameState): void {
  for (const ship of state.ships) {
    if (ship.state !== 'building' || ship.deliverAtTick === null || ship.deliverAtTick > state.tick) continue;
    ship.state = 'docked';
    ship.deliverAtTick = null;
  }
  state.ships = state.ships.filter(
    (s) => s.state !== 'pending' || s.pendingUntilTick === null || s.pendingUntilTick >= state.tick,
  );
}

/** Chance of a flight that would start now; 1 while the stranger's promise is open. */
export const departureChance = (
  state: GameState,
  mission: Pick<Mission, 'requires'>,
  difficulty: Difficulty,
): number => (state.cantina.story.left.stranger > 0 ? 1 : successChance(state, mission, difficulty));

export function successChance(state: GameState, mission: Pick<Mission, 'requires'>, difficulty: Difficulty): number {
  const rules = config.game.missions.difficulty;
  const pilot = advisor(state, 'pilot');
  const pilotRank = pilot && !isLocked(state, pilot) ? pilot.rank : 0;
  let chance = rules.base_chance[difficulty] + pilotRank * rules.pilot_rank_bonus_pct;
  const gate = gateOf(mission);
  if (gate) chance += Math.max(0, knowledgeLevel(state, gate[0]) - gate[1]) * rules.knowledge_bonus_pct_per_level;
  return Math.min(rules.chance_cap, chance);
}

/** Opens unexplored tiles outside the colony, nearest first, and returns how many there were. */
function revealTiles(state: GameState, count: number): number {
  const opened = state.tiles
    .filter((t) => !t.isExplored && !t.isColonyZone)
    .sort((a, b) => a.ring - b.ring || a.q - b.q || a.r - b.r)
    .slice(0, count);
  for (const tile of opened) tile.isExplored = true;
  return opened.length;
}

/** Pays out and returns what the log names; research AP write their own event. */
function payRewards(
  state: GameState,
  reward: Reward,
  seed: bigint,
  multiplier: number,
  factor: number,
  researchId: number | undefined,
): Record<string, number> {
  const paid: Record<string, number> = {};
  const table = reward.loot_table;
  const picked = table ? (table[seededInt(seed, 0, table.length - 1)] ?? {}) : reward;
  for (const [type, raw] of Object.entries(picked)) {
    if (type === 'trust_event') {
      state.trustEvents.push({ tick: state.tick, type: raw as string });
      const trust: Partial<Record<string, number>> = config.game.trust.events;
      paid.trust = trust[raw as string] ?? 0;
      continue;
    }
    const rolled = Array.isArray(raw)
      ? seededInt(seed + BigInt(crc32(type)), Number(raw[0]), Number(raw[1]))
      : Number(raw);
    const value = Math.round(rolled * multiplier * factor);
    if (type === 'reveal_tiles') paid.reveal_tiles = revealTiles(state, value);
    else if (type === 'research_ap') {
      if (researchId !== undefined) investBonus(state, researchId, value);
    } else {
      state.resources[type as 'credits' | 'regolith' | 'compounds' | 'organics'] += value;
      if (type === 'regolith') booked(table ? 'mission_loot' : 'mission_ore', value);
      paid[type] = value;
    }
  }
  return paid;
}

/** Wear, abort and resolution of every ship that is out, bay by bay (PHP reads them in the order of its bay index). */
export function hangarMissions(state: GameState): void {
  const rules = config.game.missions.difficulty;
  const active = [...state.missions.entries()]
    .filter(([, m]) => m.state === 'active')
    .sort(([, a], [, b]) => a.bay - b.bay);
  for (const [index, mission] of active) {
    const ship = shipInBay(state, mission.bay);
    const entry = catalog[mission.key];
    if (ship?.state !== 'dispatched') continue;

    const status = statusValue(ship.statusPoints - shipConfig(ship.shipId)[1].wear_per_sol);
    if (status <= 0) {
      ship.statusPoints = 0;
      ship.state = 'docked';
      mission.state = 'aborted';
      mission.recallTick = state.tick;
      record(state, 'hangar.mission_aborted', { mission_key: mission.key });
      continue;
    }
    ship.statusPoints = status;
    if (state.tick < returnTick(mission)) continue;

    // The mission's position within the run seeds success and rewards (RunSeed::rowOrdinal).
    const seed = reduceSeed(BigInt(state.seed)) + BigInt(index + 1);
    // A mission that left the catalog still comes home, without a reward.
    let success: boolean;
    let rewards: Record<string, number> = {};
    if (mission.key === FIND_MISSION) {
      // No roll: the flight succeeds if the find is still there.
      const brought = mission.target ? completeFindFlight(state, mission.target, ship.shipId) : null;
      success = brought !== null;
      if (brought) rewards = brought;
    } else {
      success =
        !entry ||
        mission.sure === true ||
        seededInt(seed + 1n, 0, 9999) / 10000 <= successChance(state, entry, mission.difficulty);
    }
    if (mission.key === FIND_MISSION) {
      // Paid above.
    } else if (success) {
      const multiplier = rules.reward_multiplier[mission.difficulty];
      const factor = yieldFactor(state, mission.key);
      if (entry) rewards = payRewards(state, entry.reward, seed, multiplier, factor, mission.researchId);
    } else if (mission.difficulty === 'hard') {
      ship.statusPoints = statusValue(Math.max(0, status - rules.hard_fail_extra_wear));
    }
    ship.state = 'docked';
    mission.state = 'completed';
    mission.succeeded = success;
    if (success) record(state, 'hangar.mission_completed', { mission_key: mission.key, rewards });
    else {
      record(state, 'hangar.mission_failed', {
        mission_key: mission.key,
        ...(mission.key === FIND_MISSION ? { find_missing: true } : {}),
      });
    }
  }
}
