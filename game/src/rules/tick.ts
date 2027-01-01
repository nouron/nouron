// Economy phases of the Sol tick: decay, production, food, supply, trust,
// credits and advisor upkeep. The order of the phases is part of the behaviour.
import { isLocked } from './ap.ts';
import { buildingById, config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { freeSupply, isBroken, levelOf, statusValue, supplyCap, workingLevel, workplaces } from './economy.ts';
import { BIO_FACILITY, COMMAND_CENTER, HARVESTER, SECURITY_HUB } from './ids.ts';
import { encounters } from './encounters.ts';
import { cantinaSol } from './cantina.ts';
import { merchantSol } from './merchant.ts';
import { channelTrust, relayIncome } from './homeChannel.ts';
import { hangarDeliveries, hangarMissions } from './hangar.ts';
import { levelDown, RESOURCE_KEYS } from './levelDown.ts';
import { nexusTrust } from './nexusEffects.ts';
import { nexusImportDeliveries } from './trade.ts';
import { deliverSalvage } from './findFlight.ts';

const RES_ORGANICS = 5;
import { curveYield, type KnowledgeKey, knowledgeLevel } from './knowledge.ts';
import { booked } from './ledger.ts';

/** PHP round(): halves away from zero (Math.round goes towards +infinity). */
const round = (value: number): number => Math.sign(value) * Math.round(Math.abs(value));

function decay(state: GameState): void {
  const hubLevel = workingLevel(state, SECURITY_HUB);
  // By id, like Laravel walks its rows: the log lists the drops in this order.
  const rows = [...state.buildings].sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId);
  for (const b of rows) {
    if (b.level <= 0 || isBroken(b)) continue;
    const status = statusValue(b.statusPoints - buildingById(b.buildingId).decayRate);
    if (status > 0) b.statusPoints = status;
    else levelDown(state, b, hubLevel);
  }
}

/** Workplaces including those knowledge occupies (ResourcesService::getSupplyBreakdown). */
const jobsOf = (state: GameState): number => state.resources.supply - freeSupply(state);

/** Share of the workplaces that colonists fill; production shrinks with it. */
export function staffingShare(state: GameState): number {
  const jobs = jobsOf(state);
  return jobs === 0 ? 1 : Math.min(1, Math.max(0, state.resources.supply) / jobs);
}

const running = (state: GameState, untilTick: number | null): boolean => untilTick === null || untilTick < state.tick;

function harvest(state: GameState, share: number): void {
  const fresh: Partial<Record<string, number>> = config.game.harvester.fresh_yield;
  const max: Partial<Record<string, number>> = config.game.harvester.resource_max;
  const bonusCurve: Record<string, number> = config.game.geology_harvester_bonus_per_level;
  // Geology counts for one Harvester only: the first that produces.
  let geology = curveYield(bonusCurve, knowledgeLevel(state, 'geology'));
  for (const b of state.buildings) {
    if (b.buildingId !== HARVESTER || b.level <= 0 || isBroken(b)) continue;
    if (!running(state, b.pendingUntilTick) || !running(state, b.outageUntilTick)) continue;
    const tile = state.tiles.find((t) => t.q === b.tileX && t.r === b.tileY);
    const deposit = tile && max[tile.tileType];
    if (!tile || !deposit) continue;
    const remaining = Math.min(tile.resourceAmount ?? deposit, deposit);
    const base = fresh[tile.tileType] ?? 0;
    const producing = remaining > 0 && base > 0;
    const credited = producing ? round((base + geology) * share) : 0;
    if (producing) geology = 0;
    state.resources.regolith += credited;
    // The geology share is what the bonus added after staffing rounding.
    const own = producing ? round(base * share) : 0;
    booked('harvester_base', own);
    booked('geology', credited - own);
    tile.resourceMax = deposit;
    tile.resourceAmount = Math.max(0, remaining - credited);
  }
}

function production(state: GameState): void {
  for (const b of state.buildings) {
    if (b.pendingUntilTick !== null && b.pendingUntilTick < state.tick) b.pendingUntilTick = null;
  }
  const share = staffingShare(state);
  harvest(state, share);

  if (workingLevel(state, BIO_FACILITY) > 0) {
    const curve: Record<string, number> = config.game.agronomy_agrardom_bonus_per_level;
    state.resources.organics += round(curveYield(curve, knowledgeLevel(state, 'agronomy')) * share);
  }

  const curves: Partial<Record<string, Partial<Record<string, Record<string, number>>>>> = config.game.production_curve;
  for (const [buildingId, outputs] of Object.entries(curves)) {
    if (Number(buildingId) === HARVESTER) continue;
    const building = state.buildings.find((b) => b.buildingId === Number(buildingId));
    if (!building || building.level <= 0 || isBroken(building) || !running(state, building.pendingUntilTick)) continue;
    for (const [id, key] of RESOURCE_KEYS) {
      const curve = outputs?.[String(id)];
      if (!curve) continue;
      const amount = round(curveYield(curve, building.level) * share);
      state.resources[key] += amount;
      if (key === 'regolith') booked('production', amount);
    }
  }
}

/** Organics the employed colonists eat per Sol. */
export function foodNeed(state: GameState): number {
  const employed = Math.min(Math.max(0, state.resources.supply), Math.max(0, jobsOf(state)));
  return Math.trunc(employed / Math.max(1, config.game.food.supply_per_eater));
}

/** What the next Sol would grow and eat (ResourceFlowService::organicsBalance). */
export function organicsBalance(state: GameState): { harvest: number; need: number } {
  const share = staffingShare(state);
  const farm = state.buildings.find((b) => b.buildingId === BIO_FACILITY);
  if (!farm || farm.level <= 0 || isBroken(farm)) return { harvest: 0, need: foodNeed(state) };
  const curves: Record<string, Record<string, number>> = config.game.production_curve['41'];
  const bonus: Record<string, number> = config.game.agronomy_agrardom_bonus_per_level;
  const yields = running(state, farm.pendingUntilTick)
    ? round(curveYield(curves[String(RES_ORGANICS)] ?? {}, farm.level) * share)
    : 0;
  const grown = yields + round(curveYield(bonus, knowledgeLevel(state, 'agronomy')) * share);
  return { harvest: grown, need: foodNeed(state) };
}

function food(state: GameState): void {
  const need = foodNeed(state);
  const stock = state.resources.organics;
  const consumed = Math.min(stock, Math.max(0, need));
  state.resources.organics -= consumed;
  if (need < 1 || stock >= need) {
    state.hunger = { streak: 0, unfed: 0, need: 0 };
    if (need >= 1) state.trustEvents.push({ tick: state.tick, type: 'well_fed' });
    return;
  }
  state.hunger = { streak: state.hunger.streak + 1, unfed: need - consumed, need };
}

/** Events of the last Sols, faded by their profile. */
export function eventTrust(state: GameState): number {
  const values: Partial<Record<string, number>> = config.game.trust.events;
  const profiles: Record<string, number[]> = config.game.trust.event_profiles;
  const assigned: Partial<Record<string, string>> = config.game.trust.event_profile;
  // Several events of one type on one Sol count once.
  const unique = new Map(state.trustEvents.map((e) => [`${e.type}|${e.tick}`, e]));
  const mitigation = workingLevel(state, SECURITY_HUB) > 0 ? config.buildings.securityHub.trust_event_mitigation : 0;

  let sum = 0;
  for (const { type, tick } of unique.values()) {
    let delta = values[type] ?? 0;
    if (delta < 0) delta = Math.min(0, delta + mitigation);
    const percent = (profiles[assigned[type] ?? 'instant'] ?? [100])[state.tick - tick];
    if (percent !== undefined) sum += round((delta * percent) / 100);
  }
  return sum;
}

/** Grows with every hungry Sol in a row up to the unfed share, so that no colony collapses overnight (owner 2026-12-29). */
export function hungerTrust({ hunger }: Pick<GameState, 'hunger'>): number {
  const rules = config.game.food;
  if (hunger.streak < 1) return 0;
  const share = hunger.need > 0 ? hunger.unfed / hunger.need : 0;
  const malus = Math.min(round(share * rules.hunger_share_malus), hunger.streak * rules.hunger_malus_per_sol);
  return -Math.max(rules.hunger_base_malus, malus);
}

export function homesickTrust({ tick }: Pick<GameState, 'tick'>): number {
  const { every_sols: every, points } = config.game.trust.homesickness;
  return 0 - Math.floor(tick / every) * points;
}

/** Trust split by source; `total` is the clamped sum. */
export function trustBreakdown(state: GameState) {
  const perLevel = new Map(
    Object.values(config.buildings).map((b) => [b.id, 'trust_per_lv' in b ? b.trust_per_lv : 0]),
  );
  const parts = {
    base: config.game.trust.base,
    buildings: state.buildings
      .filter((b) => b.statusPoints > 0)
      .reduce((sum, b) => sum + (perLevel.get(b.buildingId) ?? 0) * b.level, 0),
    research: Object.entries(config.knowledge).reduce(
      (sum, [key, k]) => sum + k.trust_per_lv * knowledgeLevel(state, key as KnowledgeKey),
      0,
    ),
    events: eventTrust(state),
    hunger: hungerTrust(state),
    homesick: homesickTrust(state),
    channel: channelTrust(state),
    nexus: nexusTrust(state),
  };
  const sum = Object.values(parts).reduce((a, b) => a + b, 0);
  return { ...parts, total: Math.max(config.game.trust.min, Math.min(config.game.trust.max, sum)) };
}

/**
 * Trust as the next Sol will count it, if nothing else happens: events move one Sol on, and the colony eats
 * from its stock and what it grows.
 */
export function nextTrust(state: GameState): number {
  const tick = state.tick + 1;
  const { harvest, need } = organicsBalance(state);
  const unfed = Math.max(0, need - state.resources.organics - harvest);
  const fed = unfed === 0;
  return trustBreakdown({
    ...state,
    tick,
    hunger: fed ? { streak: 0, unfed: 0, need: 0 } : { streak: state.hunger.streak + 1, unfed, need },
    trustEvents: fed && need >= 1 ? [...state.trustEvents, { tick, type: 'well_fed' }] : state.trustEvents,
  }).total;
}

function trust(state: GameState): void {
  state.trustParts = trustBreakdown(state);
  state.resources.trust = state.trustParts.total;
}

function credits(state: GameState): void {
  if (levelOf(state, COMMAND_CENTER) <= 0) return;
  const subsidy = config.game.credits.nexus_subsidy;
  const relay = relayIncome(state);
  const total = subsidy + relay;
  state.resources.credits += total;
  if (total > 0) {
    record(state, 'colony.passive_credits', {
      subsidy,
      relay_bonus: relay,
      total,
    });
  }
}

/** What the colony cannot pay is added to the Nexus debt. */
function upkeep(state: GameState): void {
  const byRank: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const due = state.advisors.reduce((sum, a) => sum + (byRank[String(a.rank)] ?? 10), 0);
  const paid = Math.min(state.resources.credits, due);
  state.resources.credits -= paid;
  state.run.nexusDebt += due - paid;
  for (const advisor of state.advisors) {
    if (!isLocked(state, advisor)) advisor.activeTicks++;
  }
}

/** Books one Sol of the colony economy and advances to the next one. */
export function economyTick(draft: GameState): void {
  // As in SolController: raise the Sol first, the tick then books the new one.
  draft.tick++;
  hangarDeliveries(draft);
  nexusImportDeliveries(draft);
  deliverSalvage(draft);
  hangarMissions(draft);
  decay(draft);
  production(draft);
  food(draft);
  encounters(draft);
  draft.resources.supply = supplyCap(draft);
  if (levelOf(draft, COMMAND_CENTER) > 0 && workplaces(draft) >= draft.resources.supply) draft.supplyCapFull = true;
  trust(draft);
  credits(draft);
  upkeep(draft);
  cantinaSol(draft);
  merchantSol(draft);
}
