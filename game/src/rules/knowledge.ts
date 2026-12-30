// Knowledge, project bonus discounts and the daily AP cap.
import { RuleError } from '../action.ts';
import { config, researches } from '../data.ts';
import { record } from '../events.ts';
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
  const lasting =
    base < config.game.min_discountable_cost_ap ? 0 : curveYield(curve, knowledgeLevel(state, 'construction'));
  // A voucher from the cantina also works on small projects.
  const discount = lasting + (activeVoucher(state)?.amount ?? 0);
  return Math.max(Math.min(base, config.game.project_min_cost_ap), base - discount);
}

/** The largest voucher that is neither used nor expired. */
export function activeVoucher(state: GameState): GameState['cantina']['vouchers'][number] | undefined {
  return state.cantina.vouchers
    .filter((v) => !v.consumed && (v.expiresTick === null || v.expiresTick > state.tick))
    .sort((a, b) => b.amount - a.amount)[0];
}

function definition(id: number) {
  const entry = Object.values(config.knowledge).find((k) => k.id === id);
  const research = researches.find((r) => r.id === id);
  if (!entry || !research) throw new RuleError('entity_not_found');
  const costs: Partial<Record<string, number>> = entry.levelup_costs;
  return { costs, maxLevel: Math.max(0, ...Object.keys(costs).map(Number)), research };
}

export function apForLevelup(state: GameState, costs: Partial<Record<string, number>>, level: number): number {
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
  if (!Object.values(config.knowledge).some((k) => k.id === id)) return 'entity_not_found';
  const open = levelupBlocker(state, id);
  return open === 'insufficient_ap_invested' ? null : open;
}

/**
 * Bonus AP from the cantina: straight into the knowledge, past the pool and the per-Sol cap, over
 * several levels if they suffice. What no gate lets through lapses.
 */
export function investBonus(state: GameState, id: number, points: number, source?: string): BonusResult {
  const key = Object.entries(config.knowledge).find(([, k]) => k.id === id)?.[0] ?? null;
  type BonusEvent = 'knowledge.bonus_lapsed' | 'knowledge.bonus_breakthrough' | 'knowledge.bonus_progress';
  const book = (event: BonusEvent, result: BonusResult): BonusResult => {
    record(state, event, { ...(source ? { source } : {}), ...result });
    return result;
  };
  const refused = knowledgeBlocker(state, id);
  if (refused !== null) {
    const level = state.knowledge.find((k) => k.researchId === id)?.level ?? 0;
    return book('knowledge.bonus_lapsed', {
      accepted: false,
      knowledge_id: id,
      knowledge_key: key,
      ap_invested: 0,
      level_before: level,
      level,
      leveled_up: false,
      ap_forfeited: Math.max(0, points),
      block_reason: refused,
    });
  }
  const { costs, research } = definition(id);
  const levelBefore = state.knowledge.find((k) => k.researchId === id)?.level ?? 0;
  let row = state.knowledge.find((k) => k.researchId === id);
  if (!row) {
    row = { researchId: id, level: 0, apSpent: 0, statusPoints: research.maxStatusPoints };
    state.knowledge.push(row);
  }
  let remaining = points;
  let total = points;
  let reason: string | null = null;
  while (remaining > 0) {
    const threshold = apForLevelup(state, costs, row.level);
    // A bar already over the threshold (a discount lowered it) carries on like bonus AP.
    if (row.apSpent > threshold) {
      remaining += row.apSpent - threshold;
      total += row.apSpent - threshold;
      row.apSpent = threshold;
    }
    const need = threshold - row.apSpent;
    if (need > remaining) {
      row.apSpent += remaining;
      remaining = 0;
      break;
    }
    row.apSpent = threshold;
    remaining -= need;
    reason = levelupBlocker(state, id);
    if (reason !== null) break;
    levelup(state, id);
    if (remaining > 0) {
      reason = knowledgeBlocker(state, id);
      if (reason !== null) break;
    }
  }
  const leveledUp = row.level > levelBefore;
  return book(leveledUp ? 'knowledge.bonus_breakthrough' : 'knowledge.bonus_progress', {
    accepted: true,
    knowledge_id: id,
    knowledge_key: key,
    ap_invested: Math.min(Math.max(0, points), total - remaining),
    level_before: levelBefore,
    level: row.level,
    leveled_up: leveledUp,
    ap_forfeited: reason !== null ? remaining : 0,
    block_reason: reason,
  });
}

/** Outcome of bonus AP, in the shape the screens show (KnowledgeBonusResult). */
export type BonusResult = {
  accepted: boolean;
  knowledge_id: number;
  knowledge_key: string | null;
  ap_invested: number;
  level_before: number;
  level: number;
  leveled_up: boolean;
  ap_forfeited: number;
  block_reason: string | null;
};

/** Raises every knowledge whose bar was full and waited for a building. */
export function raiseWaitingKnowledge(state: GameState): void {
  for (const { researchId } of state.knowledge) {
    if (levelupBlocker(state, researchId) === null) levelup(state, researchId);
  }
}

const AP_PACKAGE = 'ap_package';

/** The merchant's AP package also lifts the daily limit of research, by as many AP as it holds. */
export function liftDailyCap(state: GameState, ap: number): void {
  recordDaily(state, AP_PACKAGE, ap);
}

/** What a knowledge has taken this Sol, and what it still takes: its own limit plus the rest of the package. */
export function dailyCap(state: GameState, id: number): { cap: number; spent: number; remaining: number } {
  const own = config.game.knowledge_ap_cap_per_sol.base + capBonus(state, 'scientist');
  const spentOn = (knowledge: number) => dailySpent(state, `knowledge:${String(knowledge)}`);
  const beyond = Object.values(config.knowledge).reduce((sum, k) => sum + Math.max(0, spentOn(k.id) - own), 0);
  const spent = spentOn(id);
  const remaining = Math.max(0, own - spent) + Math.max(0, dailySpent(state, AP_PACKAGE) - beyond);
  return { cap: Math.max(own, spent + remaining), spent, remaining };
}

/** Whether the knowledge still takes an AP of the player today. */
export function takesAp(state: GameState, id: number): boolean {
  const { apSpent, apForLevelup: needed } = knowledgeProgress(state, id);
  return investBlocker(state, id, 1) === null && apSpent < needed;
}

function investBlocker(state: GameState, id: number, ap: number): string | null {
  const { maxLevel, research } = definition(id);
  const level = state.knowledge.find((k) => k.researchId === id)?.level ?? 0;
  if (level >= maxLevel) return 'max_level';
  if (buildingLevel(state, research.requiredBuildingId) < research.requiredBuildingLevel) return 'requires_building';
  if (dailyCap(state, id).remaining < ap) return 'knowledge_ap_cap';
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

/** What the techtree screen shows about one knowledge. */
export function knowledgeProgress(state: GameState, id: number) {
  const { costs, maxLevel } = definition(id);
  const row = state.knowledge.find((k) => k.researchId === id);
  const level = row?.level ?? 0;
  return {
    level,
    apSpent: row?.apSpent ?? 0,
    apForLevelup: apForLevelup(state, costs, level),
    maxLevel,
    apCap: dailyCap(state, id),
  };
}
