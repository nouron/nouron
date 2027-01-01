// Scores what to do next instead of taking the first rule that applies (port of the PHP utility bot).
import { buildingById, config } from '../src/data.ts';
import { apTotal } from '../src/rules/ap.ts';
import { levelupAp as levelupApAt, placementCost, reservesFirstLevel } from '../src/rules/economy.ts';
import {
  BIO_FACILITY,
  COMMAND_CENTER,
  HANGAR,
  HOUSING,
  SCIENCELAB,
  TRADING_POST,
  UPLINK_STATION,
} from '../src/rules/ids.ts';
import { curveYield } from '../src/rules/knowledge.ts';
import { nexusPrice } from '../src/rules/nexusEffects.ts';
import { foodNeed } from '../src/rules/tick.ts';
import * as l from './legacy.ts';
import type { Answer, BotSession } from './session.ts';
import * as w from './world.ts';

const CONSTRUCTION = 90;
const CARTOGRAPHY = 91;
const GEOLOGY = 92;
const AGRONOMY = 93;
/** Legacy rules that always go first in their band, whatever the scores say. */
const MANDATORY = ['answer_sanction', 'answer_request', 'repair_critical', 'place_agrardom', 'feed_colony'];

const WEIGHTS = {
  gamma: 0.95,
  horizon_max: 40,
  lambda_ap_start: 1.5,
  lambda_ap_ema: 0.3,
  lambda_ap_max: 9,
  price: { credits: 0.04, organics: 1, compounds: 3, trust: 2 },
  scarcity_clamp: [0.5, 4] as const,
  trust_danger_margin: 10,
  trust_danger_factor: 4,
  w_phase1: 40,
  phase1_urgency_from_sol: 15,
  phase1_urgency_step: 0.2,
  w_tier: 30,
  w_path_open: 30,
  structural_offset: 1,
  objective_base: 150,
  opening_bias: 30,
  opening_bias_until_sol: 15,
  research_floor: 0,
  research_min_density: 0.9,
  cc_levelups_per_sol: 0.1,
  long_missions_per_sol: 0.2,
  income_floor_rg: 8,
  goal_max_wait_sols: 5,
  min_net: 0.01,
};

const TRUST_MARGIN = 5;
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
interface Entry {
  id: number;
  trust_per_lv?: number;
  credits?: number;
}
const byId = (table: object, id: number): Entry | undefined =>
  Object.values(table as Record<string, Entry>).find((x) => x.id === id);

interface Objective {
  current: number;
  target: number;
}
interface Goal {
  kind: 'cc' | 'path' | 'upgrade';
  key: string;
  regolithCost: number;
  net: number;
  step: string;
  ready: boolean;
}
const milliRatio = (g: Goal): number => Math.round((g.net / Math.max(1, g.regolithCost)) * 1000);

/** What the valuations read, captured once per decision. */
function capture(b: BotSession) {
  const weights = {
    ...WEIGHTS,
    w_objective: b.profile.objectiveFocus * WEIGHTS.objective_base,
    credit_reserve_factor: 1.1 + 0.4 * b.profile.savingsAggressiveness,
    opening_bias: b.profile.opening === 'auto' ? 0 : WEIGHTS.opening_bias,
  };
  const [lo, hi] = weights.scarcity_clamp;
  const scarcity = (demand: number, stock: number) => Math.max(lo, Math.min(hi, demand / Math.max(1, stock)));
  const visible = w.visibleObjectives(b);
  const objectives = new Map<string, Objective>(
    b.state.run.objectives
      .filter((o) => o.completedAt === null && visible.includes(o.taskKey))
      .sort(w.by((o) => [o.taskKey]))
      .map((o) => [o.taskKey, { current: o.current, target: o.target }]),
  );
  const upkeepTable: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const upkeep = sum(b.state.advisors.map((a) => upkeepTable[String(a.rank)] ?? 0));
  const creditDemand =
    upkeep * 10 +
    (objectives.has('task_credit_reserve')
      ? Math.round(config.game.run.tasks.task_credit_reserve.threshold * weights.credit_reserve_factor)
      : 0) +
    w.repaymentReserve(b, true);
  const trust = b.state.resources.trust;
  const danger = trust - config.game.run.trust_fail_threshold <= weights.trust_danger_margin;
  const gains = b.log
    .filter((e) => e.rule === 'sol_next' && e.ok)
    .slice(-3)
    .map((e) => Math.max(0, e.regolith_after - e.regolith_before));
  const price = weights.price;
  const { opening } = b.profile;

  return {
    sol: b.sol,
    weights,
    phase: w.runPhase(b),
    openingBuildingId: opening === 'auto' ? null : (l.pathBuildingOrder(opening)[0] ?? null),
    regolith: w.regolith(b),
    credits: w.credits(b),
    apAvailable: w.ap(b),
    apInflow: apTotal(b.state),
    incomeRg: Math.max(weights.income_floor_rg, gains.length === 0 ? 0 : sum(gains) / gains.length),
    lambdaAp: b.lambdaAp ?? weights.lambda_ap_start,
    advisors: b.state.advisors.length,
    objectives,
    onlyCard: b.profile.oneCard ? w.currentCard(b) : null,
    prices: {
      credits: price.credits * (1 + b.profile.savingsAggressiveness) * scarcity(creditDemand, w.credits(b)),
      organics: price.organics * scarcity((foodNeed(b.state) + provisionsPerSol(b)) * 3, w.organics(b)),
      compounds: price.compounds,
      trust: price.trust * (danger ? weights.trust_danger_factor : 1),
    },
    goal: null as Goal | null,
  };
}
type Ctx = ReturnType<typeof capture>;

const weighted = (ctx: Ctx, key: string): Objective | undefined =>
  ctx.onlyCard === null || ctx.onlyCard === key ? ctx.objectives.get(key) : undefined;

/** Discounted value of something that pays `perSol` after `latency` Sols. */
function stream(ctx: Ctx, perSol: number, latency: number): number {
  const { gamma, horizon_max } = ctx.weights;
  const h = Math.max(0, Math.min(config.game.run.tick_limit - ctx.sol, horizon_max)) - latency;
  const discount = h <= 0 ? 0 : (gamma * (1 - gamma ** h)) / (1 - gamma);
  return perSol * gamma ** latency * discount;
}

const urgency = (ctx: Ctx): number => {
  const { phase1_urgency_from_sol: from, phase1_urgency_step: step } = ctx.weights;
  return ctx.sol <= from ? 1 : 1 + step * (ctx.sol - from);
};

const regolithHold = (ctx: Ctx): number => {
  if (!ctx.goal) return 0;
  const income = Math.max(1, ctx.incomeRg);
  const sols = Math.ceil(Math.max(0, ctx.goal.regolithCost - ctx.regolith) / income);
  return Math.max(0, ctx.goal.regolithCost - Math.floor(sols * income));
};

/** What delaying the savings goal by spending Regolith now costs. */
function opportunityCost(ctx: Ctx, spend: number, key: string): number {
  if (!ctx.goal || spend <= 0 || key === ctx.goal.key) return 0;
  const beyond = spend - Math.max(0, ctx.regolith - regolithHold(ctx));
  if (beyond <= 0) return 0;
  return ctx.goal.net * (1 - ctx.weights.gamma ** (beyond / Math.max(1, ctx.incomeRg)));
}

// --- valuations -----------------------------------------------------------

interface Estimate {
  terms: Record<string, number>;
  apCost: number;
  regolithCost: number;
  cycleAp: number;
}
const net = (e: Estimate): number => sum(Object.values(e.terms));

const advisorSlotValue = (ctx: Ctx): number =>
  stream(
    ctx,
    config.game.advisor.ap_per_rank['1'] * ctx.lambdaAp - config.game.advisor.upkeep['1'] * ctx.prices.credits,
    1,
  );

const provisionsPerSol = (b: BotSession): number => config.missions.organika_per_sol * b.state.ships.length;
const agrardomLevel = (b: BotSession): number => w.rows(b, BIO_FACILITY).find((r) => r.tileX !== null)?.level ?? 0;

function foodDeficit(b: BotSession): number {
  const curve: Record<string, number> = config.game.production_curve['41']['5'];
  return Math.max(0, foodNeed(b.state) + provisionsPerSol(b) - curveYield(curve, agrardomLevel(b)));
}

function selfSufficiency(ctx: Ctx, terms: Record<string, number>, steps: number): void {
  const weight = ctx.weights.w_objective;
  if (weight <= 0 || !weighted(ctx, 'task_self_sufficiency')) return;
  terms['objective'] = (terms['objective'] ?? 0) + weight / Math.max(1, steps) / 2;
}

/**
 * Self-sufficiency only counts from a minimum of fed colonists on, for many Sols in a row. So the farm and
 * workplaces are worth something until that size is reached, with room for one lost housing level.
 */
function selfSufficiencyGrowth(b: BotSession, ctx: Ctx, row: w.Row): number {
  const weight = ctx.weights.w_objective;
  if (weight <= 0 || !weighted(ctx, 'task_self_sufficiency')) return 0;
  if (row.buildingId === BIO_FACILITY) return weight / config.buildings.bioFacility.max_level / 2;
  const wanted = config.game.run.tasks.task_self_sufficiency.min_fed + config.buildings.housingComplex.supply_cap;
  return foodNeed(b.state) < wanted ? (weight * w.levelupWorkplaces(row)) / wanted : 0;
}

/** The prosperity objective needs trust above a band for many Sols in a row: worth more until there is a margin. */
const FLIGHT_AP = config.game.finds.flight.ap_cost;

function prosperity(b: BotSession, ctx: Ctx, trust: number): number {
  if (trust <= 0 || !weighted(ctx, 'task_colony_prosperity')) return 0;
  const { min_band: key } = config.game.run.tasks.task_colony_prosperity;
  const wanted = (config.game.trust.bands.find((x) => x.key === key)?.min ?? 0) + TRUST_MARGIN;
  return b.state.resources.trust < wanted ? (ctx.weights.w_objective * trust) / (2 * TRUST_MARGIN) : 0;
}

/** AP the scanned finds take less once this hangar level stands: drone loads from level 1, the freighter from level 2. */
function waitingFindValue(b: BotSession, ctx: Ctx, target: number): number {
  if (target > 2) return 0;
  if (target === 1) return ctx.lambdaAp * sum(w.scannedFinds(b).map((f) => f.loads * (f.def.ap - FLIGHT_AP)));
  const { freighter } = config.ships;
  const owned = b.state.ships.some((s) => s.shipId === freighter.id);
  return Math.max(
    0,
    freighterFindValue(b, ctx) - (owned ? 0 : nexusPrice(b.state, freighter.nexus_cost) * ctx.prices.credits),
  );
}

/** One freighter flight per find instead of one drone flight per load. */
const freighterFindValue = (b: BotSession, ctx: Ctx): number =>
  ctx.lambdaAp * FLIGHT_AP * sum(w.scannedFinds(b).map((f) => f.loads - 1));

/** What a level of this building unlocks beyond itself. */
function unlock(b: BotSession, ctx: Ctx, id: number, target: number): number {
  if (id === HANGAR) return waitingFindValue(b, ctx, target);
  if (id !== SCIENCELAB || target !== 2 || w.knowledge(b, 'geology') > 0) return 0;
  const costs: Partial<Record<string, number>> = w.knowledgeEntry(GEOLOGY).rules.levelup_costs;
  const latency = Math.ceil((costs['1'] ?? 20) / Math.max(1, ctx.apInflow));
  const bonus: Partial<Record<string, number>> = config.game.geology_harvester_bonus_per_level;
  return stream(ctx, bonus['1'] ?? 0, latency);
}

function upgradeValue(b: BotSession, ctx: Ctx, row: w.Row): Estimate {
  const weights = ctx.weights;
  const id = row.buildingId;
  const target = row.level + 1;
  const regolith = w.regolithDue(row);
  const cycleAp = w.levelupAp(b, levelupApAt(id, target));
  const isPath = w.PATH_IDS.includes(id);
  const terms: Record<string, number> = { cost_rg: -regolith };
  if (ctx.phase === 1 && target === 1 && ((isPath && ctx.advisors < 2) || id === UPLINK_STATION)) {
    terms['phase1'] = weights.w_phase1 * urgency(ctx);
  }
  if (isPath && target >= 2) terms['tier'] = weights.w_tier;
  if (isPath && target === 1) {
    terms['path_open'] = weights.w_path_open;
    terms['advisor_slot'] = advisorSlotValue(ctx);
  }
  if (id === ctx.openingBuildingId && ctx.sol <= weights.opening_bias_until_sol)
    terms['opening'] = weights.opening_bias;
  // Every level opens another discount, which only a trading player counts on.
  if (id === TRADING_POST && b.profile.compounds === 'trade') terms['trade'] = weights.w_tier;
  const trust = byId(config.buildings, id)?.trust_per_lv ?? 0;
  if (trust > 0) terms['trust'] = trust * ctx.prices.trust;
  const unlocked = unlock(b, ctx, id, target);
  if (unlocked !== 0) terms['unlock'] = unlocked;
  if (id === BIO_FACILITY) {
    const curve: Partial<Record<string, number>> = config.game.production_curve['41']['5'];
    const food = Math.min(curve[String(target)] ?? 0, foodDeficit(b));
    if (food > 0) terms['food'] = stream(ctx, food * ctx.prices.organics, 1);
  }
  const output = weighted(ctx, 'task_engineering_output');
  if (output && weights.w_objective > 0) {
    terms['objective'] = weights.w_objective / Math.max(1, output.target);
    // The level is the goal itself, so its Regolith is no loss (as for the command center). Without
    // this a level costs more than its share of the objective is worth, and the bot hoards.
    terms['structural'] = regolith * weights.structural_offset;
  }
  const growth = selfSufficiencyGrowth(b, ctx, row) + prosperity(b, ctx, trust);
  if (growth > 0) {
    terms['objective'] = (terms['objective'] ?? 0) + growth;
    terms['structural'] = regolith * weights.structural_offset;
  }
  return { terms, apCost: Math.max(1, cycleAp - row.apSpent), regolithCost: regolith, cycleAp };
}

function ccValue(b: BotSession, ctx: Ctx, cc: w.Row): Estimate {
  const weights = ctx.weights;
  const at = cc.level;
  const target = at + 1;
  const regolith = w.regolithDue(cc);
  const cycleAp = w.levelupAp(b, levelupApAt(COMMAND_CENTER, target));
  const terms: Record<string, number> = { cost_rg: -regolith, structural: regolith * weights.structural_offset };
  if (ctx.phase === 1 && target <= 2) terms['phase1'] = weights.w_phase1 * urgency(ctx);
  if (target >= 4) terms['tier'] = weights.w_tier;
  const maxSlots = config.game.advisor.max_slots;
  if (target <= maxSlots && ctx.advisors >= Math.min(at, maxSlots)) terms['advisor_slot'] = advisorSlotValue(ctx);
  const placed = b.state.buildings.filter((r) => w.PATH_IDS.includes(r.buildingId) && r.tileX !== null).length;
  if (placed < w.PATH_IDS.length && placed >= at - 1) terms['path_slot'] = weights.w_tier;
  const caps: Record<string, number> = config.game.knowledge_cc_level_cap;
  const gated = Object.entries(caps).find(([, need]) => need === target)?.[0];
  if (gated !== undefined) {
    const value = sum(
      b.state.knowledge
        .filter((k) => k.researchId >= 90 && k.researchId <= 96 && k.level === Number(gated) - 1)
        .sort(w.by((k) => [k.researchId]))
        .map((k) => net(researchValue(b, ctx, k.researchId, k.level, k.apSpent))),
    );
    if (value > 0) terms['knowledge_cap'] = value;
  }
  return { terms, apCost: Math.max(1, cycleAp - cc.apSpent), regolithCost: regolith, cycleAp };
}

function cartographyApPerSol(ctx: Ctx, target: number): number {
  const rules = config.knowledge.cartography;
  const saved =
    rules.mission_ap_reduction.from_level === target
      ? rules.mission_ap_reduction.ap * ctx.weights.long_missions_per_sol
      : 0;
  return saved + (rules.free_explore_from_level === target ? 1 : 0);
}

/** The mission objective a knowledge level would open a mission for. */
function missionGate(ctx: Ctx, knowledge: string, level: number): Objective | undefined {
  const variety = weighted(ctx, 'task_mission_variety');
  const objective = variety ?? weighted(ctx, 'task_expedition_coverage');
  if (!objective) return undefined;
  const { order } = config.game.missions.difficulty;
  const counted = variety
    ? null
    : order.slice(order.indexOf(config.game.run.tasks.task_expedition_coverage.min_difficulty));
  const missions = Object.values(config.missions.catalog) as unknown as {
    difficulties: string[];
    target_type?: string;
    requires?: { target?: string; knowledge?: Record<string, number> };
  }[];
  const opens = missions.some(
    (m) =>
      m.requires?.target === undefined &&
      m.target_type === undefined &&
      (counted === null || counted.some((d) => m.difficulties.includes(d))) &&
      (m.requires?.knowledge?.[knowledge] ?? 0) >= level,
  );
  return opens ? objective : undefined;
}

function researchValue(b: BotSession, ctx: Ctx, id: number, at: number, apSpent: number): Estimate {
  const weights = ctx.weights;
  const target = at + 1;
  const { key, rules } = w.knowledgeEntry(id);
  const curves = rules as unknown as { ap_cost_reduction_per_lv?: Record<string, number>; trust_per_lv?: number };
  const cycleAp = w.knowledgeCost(b, id, at);
  const apCost = Math.max(1, cycleAp - apSpent);
  const latency = Math.ceil(apCost / Math.max(1, ctx.apInflow));
  const per = (table: Partial<Record<string, number>>) => table[String(target)] ?? 0;

  let effect = 0;
  if (id === GEOLOGY) effect = stream(ctx, per(config.game.geology_harvester_bonus_per_level), latency);
  if (id === CONSTRUCTION) {
    const saved = per(curves.ap_cost_reduction_per_lv ?? {}) * weights.cc_levelups_per_sol * ctx.lambdaAp;
    effect = stream(ctx, saved, latency);
  }
  if (id === CARTOGRAPHY) effect = stream(ctx, cartographyApPerSol(ctx, target) * ctx.lambdaAp, latency);
  if (id === AGRONOMY && agrardomLevel(b) > 0) {
    const food = Math.min(per(config.game.agronomy_agrardom_bonus_per_level), foodDeficit(b));
    effect = stream(ctx, food * ctx.prices.organics, latency);
  }

  const terms: Record<string, number> = { floor: weights.research_floor };
  if (effect > 0) terms['effect'] = effect;
  const trust = curves.trust_per_lv ?? 0;
  if (trust > 0) terms['trust'] = trust * ctx.prices.trust;
  const excluded: string[] = config.game.run.tasks.task_research_breadth.excluded;
  const breadth = weighted(ctx, 'task_research_breadth');
  let objective = weighted(ctx, 'task_research_lead');
  if (breadth && !excluded.includes(key)) objective = breadth;
  objective ??= missionGate(ctx, key, target);
  if (objective && weights.w_objective > 0) terms['objective'] = weights.w_objective / Math.max(1, objective.target);
  const prospers = prosperity(b, ctx, trust);
  if (prospers > 0) terms['objective'] = (terms['objective'] ?? 0) + prospers;
  if (id === AGRONOMY) {
    const levels: Record<string, number> = w.knowledgeEntry(AGRONOMY).rules.levelup_costs;
    selfSufficiency(ctx, terms, Math.max(...Object.keys(levels).map(Number)));
  }
  return { terms, apCost, regolithCost: 0, cycleAp };
}

function placementValue(ctx: Ctx, buildingId: number): Estimate {
  const weights = ctx.weights;
  const regolith = placementCost(buildingId).regolith;
  const terms: Record<string, number> = { cost_rg: -regolith, structural: regolith * weights.structural_offset };
  if (buildingId === UPLINK_STATION) terms['phase1'] = weights.w_phase1 * urgency(ctx);
  else {
    terms['tier'] = weights.w_tier;
    terms['advisor_slot'] = advisorSlotValue(ctx);
    if (ctx.phase === 1 && ctx.advisors < 2) terms['phase1'] = weights.w_phase1 * urgency(ctx);
    if (buildingId === ctx.openingBuildingId && ctx.sol <= weights.opening_bias_until_sol) {
      terms['opening'] = weights.opening_bias;
    }
  }
  return { terms, apCost: 1, regolithCost: regolith, cycleAp: 0 };
}

const upgradeRows = (b: BotSession): w.Row[] =>
  l.workRows(b).filter((r) => !w.maxLevelReached(r) && !w.ccGated(b, r) && !w.apCapped(b, r.buildingId, r.instanceId));

// --- savings goal ---------------------------------------------------------

function nextPathBuilding(b: BotSession, opening: string): number | null {
  if (!w.agrardomPlaced(b)) return null;
  const placed = w.PATH_IDS.filter((id) => w.isPlaced(b, id));
  if (placed.length >= w.ccLevel(b) - 1) return null;
  return l.pathBuildingOrder(opening).find((id) => !placed.includes(id)) ?? null;
}

const pathSupplyBlocked = (id: number, free: number): boolean => buildingById(id).supplyCost > free;

const ccRow = (b: BotSession): w.Row | undefined => w.rows(b, COMMAND_CENTER)[0];

const ccStepOpen = (b: BotSession, ctx: Ctx, cc: w.Row): boolean =>
  !w.maxLevelReached(cc) &&
  (cc.level !== 1 || w.agrardomPlaced(b)) &&
  !(ctx.phase === 1 && cc.level >= 3) &&
  l.phase1Allows(b, COMMAND_CENTER, cc.level + 1);

function goalOptions(b: BotSession, ctx: Ctx): Goal[] {
  const options: Goal[] = [];
  const add = (kind: Goal['kind'], key: string, e: Estimate, step = key, cost = e.regolithCost) => {
    options.push({ kind, key, regolithCost: cost, net: net(e), step, ready: cost <= ctx.regolith });
  };
  const cc = ccRow(b);
  if (cc && ccStepOpen(b, ctx, cc)) add('cc', `cc:25:${String(cc.level + 1)}`, ccValue(b, ctx, cc));

  const free = w.supplyFree(b);
  const path = nextPathBuilding(b, b.profile.opening);
  const housingOpen = upgradeRows(b).some((r) => r.buildingId === HOUSING);
  if (
    path !== null &&
    l.phase1AllowsPlacement(b, path) &&
    w.freeZoneTile(b) &&
    (!pathSupplyBlocked(path, free) || housingOpen)
  ) {
    add('path', `place:${String(path)}`, placementValue(ctx, path));
  }
  if (
    ctx.phase === 1 &&
    w.ccLevel(b) >= 2 &&
    w.agrardomPlaced(b) &&
    !w.isPlaced(b, UPLINK_STATION) &&
    w.freeZoneTile(b) &&
    !pathSupplyBlocked(UPLINK_STATION, free)
  ) {
    add('path', `place:${String(UPLINK_STATION)}`, placementValue(ctx, UPLINK_STATION));
  }
  for (const row of upgradeRows(b)) {
    if (!l.phase1Allows(b, row.buildingId, row.level + 1)) continue;
    if (!reservesFirstLevel(row) && w.supplyGated(row) && free < buildingById(row.buildingId).supplyCost) continue;
    const key = `invest:${String(row.buildingId)}:${String(row.instanceId)}`;
    add('upgrade', key, upgradeValue(b, ctx, row), `${key}>${String(row.level + 1)}`, w.regolithDue(row));
  }

  const { min_net: minNet, goal_max_wait_sols: maxWait } = ctx.weights;
  return options
    .filter(
      (g) =>
        g.regolithCost > 0 && g.net > minNet && (g.regolithCost - ctx.regolith) / Math.max(1, ctx.incomeRg) <= maxWait,
    )
    .sort(w.by((g) => [-milliRatio(g), g.key]));
}

/** Sticks to the step saved for unless another one is affordable now and worth more per Regolith. */
function savingsGoal(b: BotSession, ctx: Ctx): Goal | null {
  const options = goalOptions(b, ctx);
  const [best] = options;
  const sticky = options.find((o) => o.step === b.savingsGoalStep);
  const goal = sticky && !(best?.ready && milliRatio(best) > milliRatio(sticky)) ? sticky : (best ?? null);
  b.savingsGoalStep = goal?.step ?? null;
  return goal;
}

// --- candidates -----------------------------------------------------------

interface Candidate {
  name: string;
  key: string;
  band: number;
  /** Null for a legacy rule: it is not scored. */
  net: number | null;
  apCost: number;
  cycleAp: number;
  mandatory: boolean;
  run(): Promise<Answer>;
}

interface Source {
  name: string;
  band: number;
  candidates(b: BotSession, ctx: Ctx): Promise<Candidate[]> | Candidate[];
}

function scored(name: string, key: string, band: number, e: Estimate, run: Candidate['run']): Candidate {
  return { name, key, band, net: net(e), apCost: e.apCost, cycleAp: e.cycleAp, mandatory: false, run };
}

const INVEST = '/colony/building/invest';

const legacySource = (rule: l.Rule, band: number): Source => ({
  name: rule.name,
  band,
  candidates: async (b) => {
    const payload = await rule.when(b);
    if (!payload) return [];
    const mandatory = MANDATORY.includes(rule.name);
    const run = () => rule.do(b, payload);
    return [{ name: rule.name, key: rule.name, band, net: null, apCost: 0, cycleAp: 0, mandatory, run }];
  },
});

const ccSource = (band: number): Source => ({
  name: 'invest_cc',
  band,
  candidates: (b, ctx) => {
    const cc = ccRow(b);
    if (!cc || ctx.apAvailable < 1 || w.apCapped(b, COMMAND_CENTER) || !ccStepOpen(b, ctx, cc)) return [];
    const regolith = w.regolithDue(cc);
    if (regolith > ctx.regolith || !l.keepsDeliveryRegolith(b, regolith)) return [];
    const key = `cc:25:${String(cc.level + 1)}`;
    const estimate = ccValue(b, ctx, cc);
    const opportunity = opportunityCost(ctx, regolith, key);
    if (opportunity > 0) estimate.terms['opportunity'] = -opportunity;
    return [
      scored('invest_cc', key, band, estimate, () =>
        b.act('invest_cc', 'POST', INVEST, { building_id: COMMAND_CENTER }),
      ),
    ];
  },
});

const researchSource = (band: number): Source => ({
  name: 'research_knowledge',
  band,
  candidates: (b, ctx) => {
    if (ctx.apAvailable < 1) return [];
    return w.researchable(b).eligible.flatMap(({ id, level, apSpent }) => {
      const estimate = researchValue(b, ctx, id, level, apSpent);
      const excluded: string[] = config.game.run.tasks.task_research_breadth.excluded;
      const onCard =
        ctx.objectives.has('task_research_lead') ||
        (ctx.objectives.has('task_research_breadth') && !excluded.includes(w.knowledgeEntry(id).key));
      const dense = net(estimate) / Math.max(1, estimate.apCost) >= ctx.weights.research_min_density;
      if (!dense && !('objective' in estimate.terms) && !onCard) return [];
      const url = `/techtree/research/${String(id)}/order`;
      return [
        scored('research_knowledge', `research:${String(id)}`, band, estimate, () =>
          b.act(
            'research_knowledge',
            'POST',
            url,
            w.levelupReady(b, id) ? { order: 'levelup' } : { order: 'add', ap: 1 },
          ),
        ),
      ];
    });
  },
});

const upgradeSource = (band: number): Source => ({
  name: 'invest_production',
  band,
  candidates: (b, ctx) => {
    if (ctx.apAvailable < 1) return [];
    const free = w.supplyFree(b);
    const open: { row: w.Row; key: string; estimate: Estimate; opportunity: number }[] = [];
    let blockedBest = 0;
    const focused = ctx.weights.w_objective > 0 && weighted(ctx, 'task_self_sufficiency') !== undefined;
    for (const row of upgradeRows(b)) {
      if (!l.phase1Allows(b, row.buildingId, row.level + 1)) continue;
      const regolith = w.regolithDue(row);
      if (regolith > ctx.regolith || !l.keepsDeliveryRegolith(b, regolith)) continue;
      if (l.outgrowsOwnHarvest(b, row.buildingId, w.levelupWorkplaces(row), focused)) continue;
      const key = `invest:${String(row.buildingId)}:${String(row.instanceId)}`;
      const estimate = upgradeValue(b, ctx, row);
      const opportunity = opportunityCost(ctx, regolith, key);
      if (!reservesFirstLevel(row) && w.supplyGated(row) && free < buildingById(row.buildingId).supplyCost) {
        blockedBest = Math.max(blockedBest, net(estimate) - opportunity);
        continue;
      }
      open.push({ row, key, estimate, opportunity });
    }

    const path = nextPathBuilding(b, b.profile.opening);
    let goalChain = false;
    if (path !== null && pathSupplyBlocked(path, free)) {
      blockedBest = Math.max(blockedBest, net(placementValue(ctx, path)));
      goalChain = ctx.goal?.key === `place:${String(path)}`;
    }

    if (l.waitsForStaff(b)) blockedBest = Math.max(blockedBest, ctx.weights.w_path_open + ctx.weights.w_tier);

    open.sort(w.by((o) => [o.row.level, o.key]));
    let enabled = false;
    return open.map(({ row, key, estimate, opportunity }) => {
      let cost = opportunity;
      if (!enabled && blockedBest > 0 && row.buildingId === HOUSING) {
        estimate.terms['enable'] = blockedBest;
        enabled = true;
        if (goalChain) cost = 0;
      }
      if (cost > 0) estimate.terms['opportunity'] = -cost;
      const { buildingId, instanceId } = row;
      return scored('invest_production', key, band, estimate, () =>
        b.act('invest_production', 'POST', INVEST, { building_id: buildingId, instance_id: instanceId }),
      );
    });
  },
});

function nextHireCost(b: BotSession): number {
  const hired = b.state.advisors.map((a) => a.personellId);
  const next = l.HIRE_ORDER.find((id) => !hired.includes(id));
  return next === undefined ? 0 : (byId(config.advisors, next)?.credits ?? 0);
}

/** A freighter for finds nothing else can carry, before the advisors are complete. */
const freighterSource = (band: number): Source => ({
  name: 'request_freighter',
  band,
  candidates: (b, ctx) => {
    const { freighter } = config.ships;
    const reserve = Math.round(config.game.run.tasks.task_credit_reserve.threshold * ctx.weights.credit_reserve_factor);
    if (
      ctx.advisors >= 3 ||
      w.hangarLevel(b) < 2 ||
      !l.hasFreeBayFor(b, 2) ||
      b.state.ships.some((s) => s.shipId === freighter.id) ||
      ctx.credits - nexusPrice(b.state, freighter.nexus_cost) < nextHireCost(b) ||
      (ctx.objectives.has('task_credit_reserve') && ctx.credits < reserve)
    )
      return [];
    const value = freighterFindValue(b, ctx);
    if (value <= 0) return [];
    const terms = { finds: value, cost_credits: -nexusPrice(b.state, freighter.nexus_cost) * ctx.prices.credits };
    const estimate = { terms, apCost: 1, regolithCost: 0, cycleAp: 0 };
    return [
      scored('request_freighter', 'ship:freighter', band, estimate, () =>
        b.act('request_ship', 'POST', '/colony/hangar/request', { ship_id: freighter.id }),
      ),
    ];
  },
});

function sources(b: BotSession): Source[] {
  return l.rules(b.profile).flatMap((rule, band): Source[] => {
    switch (rule.name) {
      case 'invest_cc':
        return [ccSource(band)];
      case 'invest_production':
        return [upgradeSource(band)];
      case 'research_knowledge':
        return [researchSource(band)];
      case 'focus_engineering_levelup':
        return [];
      case 'request_ship':
        return [freighterSource(band), legacySource(rule, band)];
      default:
        return [legacySource(rule, band)];
    }
  });
}

// --- selection ------------------------------------------------------------

const milliScore = (c: Candidate): number => (c.net === null ? 0 : Math.round((c.net / Math.max(1, c.apCost)) * 1000));

/** The best candidate of the lowest band that has an eligible one. */
async function select(b: BotSession, list: Source[], ctx: Ctx, minBand: number): Promise<Candidate | null> {
  const eligible = (c: Candidate) =>
    !b.blockedThisSol.includes(c.name) && (c.net === null || c.net > ctx.weights.min_net);
  const found: Candidate[] = [];
  let best: number | null = null;
  for (const source of list) {
    if (best !== null && source.band > best) break;
    if (source.band < minBand || b.blockedThisSol.includes(source.name)) continue;
    for (const candidate of await source.candidates(b, ctx)) {
      if (!eligible(candidate)) continue;
      found.push(candidate);
      best = Math.min(best ?? candidate.band, candidate.band);
    }
  }
  return found.sort(w.by((c) => [c.band, -milliScore(c), c.name, c.key]))[0] ?? null;
}

/** The whole engine as one rule of the sol loop. It learns what an AP is worth from Sol to Sol. */
export function utilityRules(b: BotSession): l.Rule[] {
  const list = sources(b);
  let sol = -1;
  let cursor = -1;
  let pending: number | null = null;
  let last: number | null = null;
  let idle = false;

  const closeSol = () => {
    const marginal = idle ? 0 : last;
    if (marginal === null) return;
    const previous = b.lambdaAp ?? WEIGHTS.lambda_ap_start;
    b.lambdaAp = (1 - WEIGHTS.lambda_ap_ema) * previous + WEIGHTS.lambda_ap_ema * marginal;
  };

  return [
    {
      name: 'utility',
      when: async () => {
        if (b.sol !== sol) {
          if (sol >= 0) closeSol();
          sol = b.sol;
          cursor = -1;
          last = null;
          idle = false;
        }
        const ctx = capture(b);
        ctx.goal = savingsGoal(b, ctx);
        b.regolithHold = regolithHold(ctx);
        b.holdExemptBuildingId = ctx.goal?.kind === 'path' ? Number(ctx.goal.key.slice('place:'.length)) : null;
        const chosen = await select(b, list, ctx, cursor);
        if (!chosen) {
          idle = w.ap(b) > 0;
          return null;
        }
        pending =
          chosen.net === null
            ? null
            : Math.min(chosen.net / Math.max(1, chosen.apCost, chosen.cycleAp), WEIGHTS.lambda_ap_max);
        return chosen;
      },
      do: async (_, candidate) => {
        const chosen = candidate as Candidate;
        const res = await chosen.run();
        cursor = res.ok ? -1 : chosen.band;
        if (res.ok && pending !== null) last = pending;
        idle = false;
        return { ...res, block: chosen.name };
      },
    },
  ];
}
