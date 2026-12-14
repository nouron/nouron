// Port of ResearchService (knowledge), ProjectBonusService discounts and DailyApCapService.
import { RuleError } from '../action.ts';
import { config, researches } from '../data.ts';
import type { GameState } from '../state.ts';
import { apAvailable, capBonus, spendAp } from './ap.ts';
import { COMMAND_CENTER, SCIENCELAB } from './ids.ts';

export type KnowledgeKey = keyof typeof config.knowledge;

export const knowledgeLevel = (state: GameState, key: KnowledgeKey): number =>
  state.knowledge.find((k) => k.researchId === config.knowledge[key].id)?.level ?? 0;

/** Sum of a per-level curve up to the reached level. */
export function curveYield(curve: Record<string, number>, level: number): number {
  return Object.entries(curve)
    .filter(([step]) => Number(step) <= level)
    .reduce((sum, [, value]) => sum + value, 0);
}

const buildingLevel = (state: GameState, buildingId: number): number =>
  state.buildings.find((b) => b.buildingId === buildingId)?.level ?? 0;

export function dailySpent(state: GameState, key: string): number {
  const entry = state.dailyAp[key];
  return entry?.tick === state.tick ? entry.spent : 0;
}

export function recordDaily(state: GameState, key: string, amount: number): void {
  if (amount > 0) state.dailyAp[key] = { tick: state.tick, spent: dailySpent(state, key) + amount };
}

/** Small projects are not discounted, and a discount never goes below the floor. */
function discounted(base: number, discount: number): number {
  if (base < config.game.min_discountable_cost_ap) return base;
  return Math.max(Math.min(base, config.game.project_min_cost_ap), base - Math.max(0, discount));
}

export function discountedBuildingAp(state: GameState, base: number): number {
  const curve: Record<string, number> = config.knowledge.construction.ap_cost_reduction_per_lv;
  // ponytail: discount vouchers come with the cantina.
  return discounted(base, curveYield(curve, knowledgeLevel(state, 'construction')));
}

function definition(id: number) {
  const entry = Object.values(config.knowledge).find((k) => k.id === id);
  const research = researches.find((r) => r.id === id);
  if (!entry || !research) throw new RuleError('entity_not_found');
  const costs: Partial<Record<string, number>> = entry.levelup_costs;
  return { costs, maxLevel: Math.max(0, ...Object.keys(costs).map(Number)), research };
}

function apForLevelup(state: GameState, costs: Partial<Record<string, number>>, level: number): number {
  const curve: Record<string, number> = config.buildings.sciencelab.knowledge_ap_cost_reduction_per_lv;
  const cost = costs[String(level + 1)];
  if (cost === undefined) return 0;
  return discounted(cost, curveYield(curve, buildingLevel(state, SCIENCELAB)));
}

function levelupBlocker(state: GameState, id: number): string | null {
  const { costs, maxLevel, research } = definition(id);
  const row = state.knowledge.find((k) => k.researchId === id);
  const level = row?.level ?? 0;
  const gates: Partial<Record<string, number>> = config.game.knowledge_cc_level_cap;
  if (level >= maxLevel) return 'max_level';
  if (buildingLevel(state, COMMAND_CENTER) < (gates[String(level + 1)] ?? 0)) return 'knowledge_cc_gate';
  if (buildingLevel(state, research.requiredBuildingId) < research.requiredBuildingLevel) return 'requires_building';
  if (!row || row.apSpent < apForLevelup(state, costs, level)) return 'insufficient_ap_invested';
  return null;
}

function levelup(state: GameState, id: number): void {
  const row = state.knowledge.find((k) => k.researchId === id);
  if (!row) return;
  row.level += 1;
  row.apSpent = 0;
  row.statusPoints = definition(id).research.maxStatusPoints;
  state.trustEvents.push({ tick: state.tick + 1, type: 'research_level_up' });
}

/** Why bonus AP cannot go into this knowledge: every gate except the AP themselves. */
export function knowledgeBlocker(state: GameState, id: number): string | null {
  const open = levelupBlocker(state, id);
  return open === 'insufficient_ap_invested' ? null : open;
}

function investBlocker(state: GameState, id: number, ap: number): string | null {
  const { maxLevel, research } = definition(id);
  const level = state.knowledge.find((k) => k.researchId === id)?.level ?? 0;
  if (level >= maxLevel) return 'max_level';
  if (buildingLevel(state, research.requiredBuildingId) < research.requiredBuildingLevel) return 'requires_building';
  const cap = config.game.knowledge_ap_cap_per_sol.base + capBonus(state, 'scientist');
  if (cap - dailySpent(state, `knowledge:${id}`) < ap) return 'knowledge_ap_cap';
  return apAvailable(state) < ap ? 'insufficient_ap' : null;
}

export interface ResearchResult {
  leveledUp: boolean;
  blocked?: string;
}

/** Order "add": invest up to `ap` points and level up as soon as enough are in. */
export function addKnowledgeAp(state: GameState, id: number, ap: number): ResearchResult {
  let points = ap;
  while (points > 1 && investBlocker(state, id, points) !== null) points--;
  const blocker = investBlocker(state, id, points);
  if (blocker !== null) throw new RuleError(blocker);

  const { costs } = definition(id);
  let row = state.knowledge.find((k) => k.researchId === id);
  if (!row) {
    row = { researchId: id, level: 0, apSpent: 0, statusPoints: 0 };
    state.knowledge.push(row);
  }
  const before = row.apSpent;
  row.apSpent = Math.min(before + points, apForLevelup(state, costs, row.level));
  const spent = row.apSpent - before;
  if (spent > 0) spendAp(state, spent);
  recordDaily(state, `knowledge:${id}`, spent);

  const open = levelupBlocker(state, id);
  if (open === null) {
    levelup(state, id);
    return { leveledUp: true };
  }
  return open === 'insufficient_ap_invested' ? { leveledUp: false } : { leveledUp: false, blocked: open };
}

export function levelUpKnowledge(state: GameState, id: number): ResearchResult {
  const blocker = levelupBlocker(state, id);
  if (blocker !== null) throw new RuleError(blocker);
  levelup(state, id);
  // The PHP endpoint reports leveled_up only for the "add" order.
  return { leveledUp: false };
}
