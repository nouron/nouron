// Port of the economy phases of the GameTick command: decay, production, food, supply, trust,
// credits and advisor upkeep. The order of the phases is part of the behaviour.
// ponytail: hangar, imports, research decay, encounters, bar, merchant, events and run progress are
// not ported yet, so this is not yet a playable Sol.
import { buildingById, config } from '../data.ts';
import type { GameState } from '../state.ts';
import { buildingConfig, freeSupply, levelOf, statusValue, supplyCap } from './economy.ts';
import { BIO_FACILITY, COMMAND_CENTER, HARVESTER, SECURITY_HUB, UPLINK_STATION } from './ids.ts';
import { curveYield, type KnowledgeKey, knowledgeLevel } from './knowledge.ts';

const RES_REGOLITH = 3;
const RES_COMPOUNDS = 4;
const RES_ORGANICS = 5;

const RESOURCE_KEYS = new Map([
  [RES_REGOLITH, 'regolith'],
  [RES_COMPOUNDS, 'compounds'],
  [RES_ORGANICS, 'organics'],
] as const);

/** PHP round(): halves away from zero (Math.round goes towards +infinity). */
const round = (value: number): number => Math.sign(value) * Math.round(Math.abs(value));

const event = (state: GameState, name: string, area: string): void => {
  state.events.push({ tick: state.tick, event: name, area });
};

function decay(state: GameState): void {
  const hubLevel = levelOf(state, SECURITY_HUB);
  const { recycle_min_level: minLevel, recycle_pct: pct } = config.buildings.securityHub;

  for (const b of state.buildings) {
    if (b.level <= 0) continue;
    const building = buildingById(b.buildingId);
    const status = statusValue(b.statusPoints - building.decayRate);
    if (status > 0) {
      b.statusPoints = status;
      continue;
    }
    b.level = Math.max(1, b.level - 1);
    b.statusPoints = building.maxStatusPoints;
    event(state, 'techtree.level_down', 'techtree');
    if (hubLevel < minLevel) continue;
    const cost = buildingConfig(b.buildingId)?.build_cost ?? {};
    for (const [id, key] of RESOURCE_KEYS) {
      const base = cost[String(id)];
      if (base !== undefined) state.resources[key] += Math.max(1, Math.floor(base * pct));
    }
  }
}

/** Workplaces including those knowledge occupies (ResourcesService::getSupplyBreakdown). */
const jobsOf = (state: GameState): number => state.resources.supply - freeSupply(state);

/** Share of the workplaces that colonists fill; production shrinks with it. */
function staffingShare(state: GameState): number {
  const jobs = jobsOf(state);
  return jobs === 0 ? 1 : Math.min(1, Math.max(0, state.resources.supply) / jobs);
}

const running = (state: GameState, pendingUntilTick: number | null): boolean =>
  pendingUntilTick === null || pendingUntilTick < state.tick;

function harvest(state: GameState, share: number): void {
  const fresh: Partial<Record<string, number>> = config.game.harvester.fresh_yield;
  const max: Partial<Record<string, number>> = config.game.harvester.resource_max;
  const bonusCurve: Record<string, number> = config.game.geology_harvester_bonus_per_level;
  // Geology counts for one Harvester only: the first that produces.
  let geology = curveYield(bonusCurve, knowledgeLevel(state, 'geology'));
  for (const b of state.buildings) {
    if (b.buildingId !== HARVESTER || b.level <= 0 || !running(state, b.pendingUntilTick)) continue;
    const tile = state.tiles.find((t) => t.q === b.tileX && t.r === b.tileY);
    const deposit = tile && max[tile.tileType];
    if (!tile || !deposit) continue;
    const remaining = Math.min(tile.resourceAmount ?? deposit, deposit);
    const base = fresh[tile.tileType] ?? 0;
    const producing = remaining > 0 && base > 0;
    const credited = producing ? round((base + geology) * share) : 0;
    if (producing) geology = 0;
    state.resources.regolith += credited;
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

  if (levelOf(state, BIO_FACILITY) > 0) {
    const curve: Record<string, number> = config.game.agronomy_agrardom_bonus_per_level;
    state.resources.organics += round(curveYield(curve, knowledgeLevel(state, 'agronomy')) * share);
  }

  const curves: Partial<Record<string, Partial<Record<string, Record<string, number>>>>> = config.game.production_curve;
  for (const [buildingId, outputs] of Object.entries(curves)) {
    if (Number(buildingId) === HARVESTER) continue;
    const building = state.buildings.find((b) => b.buildingId === Number(buildingId));
    if (!building || building.level <= 0 || !running(state, building.pendingUntilTick)) continue;
    for (const [id, key] of RESOURCE_KEYS) {
      const curve = outputs?.[String(id)];
      if (curve) state.resources[key] += round(curveYield(curve, building.level) * share);
    }
  }
}

function food(state: GameState): void {
  const employed = Math.min(Math.max(0, state.resources.supply), Math.max(0, jobsOf(state)));
  const need = Math.trunc(employed / Math.max(1, config.game.food.supply_per_eater));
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
function eventTrust(state: GameState): number {
  const values: Partial<Record<string, number>> = config.game.trust.events;
  const profiles: Record<string, number[]> = config.game.trust.event_profiles;
  const assigned: Partial<Record<string, string>> = config.game.trust.event_profile;
  // Several events of one type on one Sol count once.
  const unique = new Map(state.trustEvents.map((e) => [`${e.type}|${e.tick}`, e]));
  const mitigation = levelOf(state, SECURITY_HUB) > 0 ? config.buildings.securityHub.trust_event_mitigation : 0;

  let sum = 0;
  for (const { type, tick } of unique.values()) {
    let delta = values[type] ?? 0;
    if (delta < 0) delta = Math.min(0, delta + mitigation);
    const percent = (profiles[assigned[type] ?? 'instant'] ?? [100])[state.tick - tick];
    if (percent !== undefined) sum += round((delta * percent) / 100);
  }
  return sum;
}

function trust(state: GameState): void {
  const perLevel = new Map(
    Object.values(config.buildings).map((b) => [b.id, 'trust_per_lv' in b ? b.trust_per_lv : 0]),
  );
  const fromBuildings = state.buildings
    .filter((b) => b.statusPoints > 0)
    .reduce((sum, b) => sum + (perLevel.get(b.buildingId) ?? 0) * b.level, 0);

  const { food: rules, trust: limits } = config.game;
  const hungry = state.hunger.streak >= 1;
  const share = hungry && state.hunger.need > 0 ? state.hunger.unfed / state.hunger.need : 0;
  const hunger = hungry ? -Math.max(rules.hunger_base_malus, round(share * rules.hunger_share_malus)) : 0;

  const fromKnowledge = Object.entries(config.knowledge).reduce(
    (sum, [key, k]) => sum + k.trust_per_lv * knowledgeLevel(state, key as KnowledgeKey),
    0,
  );
  // ponytail: the ship contribution follows with the hangar.
  const total = limits.base + fromBuildings + fromKnowledge + eventTrust(state) + hunger;
  state.resources.trust = Math.max(limits.min, Math.min(limits.max, total));
}

function credits(state: GameState): void {
  if (levelOf(state, COMMAND_CENTER) <= 0) return;
  const { nexus_subsidy: subsidy, relay_bonus_per_uplink_level: relay } = config.game.credits;
  const total = subsidy + levelOf(state, UPLINK_STATION) * relay;
  state.resources.credits += total;
  if (total > 0) event(state, 'colony.passive_credits', 'colony');
}

/** What the colony cannot pay is added to the Nexus debt. */
function upkeep(state: GameState): void {
  const byRank: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const due = state.advisors.reduce((sum, a) => sum + (byRank[String(a.rank)] ?? 10), 0);
  const paid = Math.min(state.resources.credits, due);
  state.resources.credits -= paid;
  state.run.nexusDebt += due - paid;
  for (const advisor of state.advisors) advisor.activeTicks++;
}

/** Books one Sol of the colony economy and advances to the next one. */
export function economyTick(draft: GameState): void {
  // As in SolController: raise the Sol first, the tick then books the new one.
  draft.tick++;
  decay(draft);
  production(draft);
  food(draft);
  draft.resources.supply = supplyCap(draft);
  trust(draft);
  credits(draft);
  upkeep(draft);
}
