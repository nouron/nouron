// Phase 2: task progress, Nexus checkpoints, score.
import { RuleError } from '../action.ts';
import { isLocked } from './ap.ts';
import { config } from '../data.ts';
import { type EventName, type PlainEvent, record } from '../events.ts';
import { reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { organicsBalance } from './tick.ts';

type Objective = GameState['run']['objectives'][number];

/** Whether the card of this phase 2 objective lies face up; `index` is its place in the draw. */
export function isRevealed(state: GameState, objective: Objective, index: number): boolean {
  const from = (config.game.run.objective_reveal_by_sol as readonly number[])[index];
  const pool: Partial<Record<string, { type: string; announced?: boolean }>> = config.game.run.tasks;
  return (
    (from !== undefined && state.tick - (state.run.phase2StartTick ?? state.tick) >= from) ||
    objective.current > 0 ||
    objective.best > 0 ||
    objective.completedAt !== null ||
    pool[objective.taskKey]?.announced === true
  );
}

function count(objective: Objective, value: number, tick: number): void {
  objective.current = value;
  if (value >= objective.target) objective.completedAt = tick;
}

function streak(objective: Objective, held: boolean, tick: number): void {
  objective.streak = held ? objective.streak + 1 : 0;
  objective.best = Math.max(objective.best, objective.streak);
  count(objective, objective.streak, tick);
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

function knowledgeSum(state: GameState, excluded: readonly string[] = []): number {
  const ids = new Set(
    Object.entries(config.knowledge)
      .filter(([key]) => excluded.includes(key))
      .map(([, k]) => k.id),
  );
  return sum(state.knowledge.filter((k) => !ids.has(k.researchId)).map((k) => k.level));
}

const happened = (state: GameState, event: EventName): number => state.events.filter((e) => e.event === event).length;

export function updateObjectives(state: GameState): void {
  const tasks = config.game.run.tasks;
  const { tick } = state;
  for (const objective of state.run.objectives.filter((o) => o.completedAt === null)) {
    switch (objective.taskKey) {
      case 'task_senior_advisors':
        count(objective, sum(state.advisors.map((a) => a.rank)), tick);
        break;
      case 'task_credit_reserve':
        streak(objective, state.resources.credits >= tasks.task_credit_reserve.threshold, tick);
        break;
      case 'task_colony_prosperity': {
        const band = config.game.trust.bands.find((b) => b.key === tasks.task_colony_prosperity.min_band);
        streak(objective, state.resources.trust >= (band?.min ?? 0), tick);
        break;
      }
      case 'task_research_lead':
        count(objective, knowledgeSum(state), tick);
        break;
      case 'task_research_breadth':
        count(objective, knowledgeSum(state, tasks.task_research_breadth.excluded), tick);
        break;
      case 'task_self_sufficiency': {
        const { harvest, need } = organicsBalance(state);
        const fed = harvest >= need && need >= tasks.task_self_sufficiency.min_fed && state.hunger.streak === 0;
        streak(objective, fed, tick);
        break;
      }
      case 'task_engineering_output':
        count(objective, sum(state.buildings.map((b) => b.level)), tick);
        break;
      case 'task_nexus_delivery':
        count(objective, happened(state, 'colony.nexus_delivery'), tick);
        break;
      case 'task_nexus_repayment':
        count(objective, happened(state, 'colony.nexus_repayment'), tick);
        break;
      case 'task_expedition_coverage': {
        const { order } = config.game.missions.difficulty;
        const counted = order.slice(order.indexOf(tasks.task_expedition_coverage.min_difficulty));
        count(objective, state.missions.filter((m) => m.succeeded && counted.includes(m.difficulty)).length, tick);
        break;
      }
      case 'task_mission_variety':
        count(objective, new Set(state.missions.filter((m) => m.succeeded).map((m) => m.key)).size, tick);
        break;
      case 'task_trade_volume':
        count(objective, state.merchant.visits.flatMap((v) => v.items).filter((i) => i.sold).length, tick);
        break;
      case 'task_cantina_circle': {
        const { level, count: figures } = tasks.task_cantina_circle;
        const closest = state.cantina.relationships.map((r) => r.level).sort((a, b) => b - a);
        count(objective, sum(closest.slice(0, figures).map((l) => Math.min(l, level))), tick);
        break;
      }
    }
  }
}

/** A requirement of 50 means: some task reached half. Each requirement needs a task of its own. */
function meetsLadder(state: GameState, requirements: number[]): boolean {
  const open = [...state.run.objectives];
  return [...requirements]
    .sort((a, b) => b - a)
    .every((percent) => {
      const index = open.findIndex(
        (o) => o.completedAt !== null || Math.max(o.current, o.best) * 100 >= percent * Math.max(1, o.target),
      );
      if (index >= 0) open.splice(index, 1);
      return index >= 0;
    });
}

const freeAdvisors = (state: GameState) => state.advisors.filter((a) => !isLocked(state, a));

function lockRandomAdvisor(state: GameState, until: number): void {
  const free = freeAdvisors(state);
  const seed = reduceSeed(BigInt(state.seed)) + 7907n + BigInt(state.tick) * 337n;
  const advisor = free[seededInt(seed, 0, free.length - 1)];
  if (advisor) advisor.lockedUntilTick = until;
}

interface Sanction {
  fee: number;
  lock_sols_chosen: number;
  lock_sols_unanswered: number;
}

interface Checkpoint {
  requirements: number[];
  event: PlainEvent;
  notice_event?: PlainEvent;
  sanction?: Sanction;
}

const checkpoints = (): Partial<Record<string, Checkpoint>> => config.game.run.nexus_checkpoints;

/** The terms of the one checkpoint that carries a sanction. */
export function sanctionTerms(): Sanction {
  const found = Object.values(checkpoints()).find((c) => c?.sanction)?.sanction;
  if (!found) throw new RuleError('no_sanction');
  return found;
}

/** What the Credits do not cover goes on the Nexus debt. */
function chargeFee(state: GameState): void {
  const { fee } = sanctionTerms();
  const paid = Math.min(state.resources.credits, fee);
  state.resources.credits -= paid;
  state.run.nexusDebt += fee - paid;
  record(state, 'run.nexus_sanction_fee');
}

export function nexusCheckpoint(state: GameState): void {
  const checkpoint = checkpoints()[String(state.tick - (state.run.phase2StartTick ?? state.tick))];
  if (!checkpoint) return;
  const push = (event: PlainEvent) => {
    if (happened(state, event) === 0) record(state, event);
  };
  if (meetsLadder(state, checkpoint.requirements)) {
    if (checkpoint.notice_event) push(checkpoint.notice_event);
    return;
  }
  if (happened(state, checkpoint.event) > 0) return;
  push(checkpoint.event);
  if (!checkpoint.sanction) return;
  if (freeAdvisors(state).length === 0) chargeFee(state);
  else state.sanction = { tick: state.tick, personellId: null };
}

/** Whether Nexus still waits for the player's answer. */
export const sanctionOpen = (state: GameState): boolean => state.sanction?.personellId === null;

/** The player's answer: the fee, or the advisor named, who leaves when this Sol ends. */
export function answerSanction(state: GameState, choice: 'fee' | 'advisor', personellId?: number): void {
  const open = state.sanction;
  if (!open || !sanctionOpen(state)) throw new RuleError('no_sanction');
  if (choice === 'fee') {
    chargeFee(state);
    state.sanction = null;
  } else {
    const advisor = freeAdvisors(state).find((a) => a.personellId === personellId);
    if (!advisor) throw new RuleError('advisor_not_found');
    open.personellId = advisor.personellId;
    record(state, 'run.nexus_sanction_withdrawn');
  }
}

/** The Sol ends: the named advisor leaves, or Nexus picks one. Full Sols from the next one on. */
export function settleSanction(state: GameState): void {
  const { sanction } = state;
  if (!sanction) return;
  state.sanction = null;
  const terms = sanctionTerms();
  const named = state.advisors.find((a) => a.personellId === sanction.personellId);
  if (named) {
    named.lockedUntilTick = state.tick + 1 + terms.lock_sols_chosen;
    return;
  }
  if (freeAdvisors(state).length === 0) {
    chargeFee(state);
    return;
  }
  lockRandomAdvisor(state, state.tick + 1 + terms.lock_sols_unanswered);
  record(state, 'run.nexus_sanction_lapsed');
}

export function score(state: GameState): number {
  if (state.run.status === 'failed') return 0;
  const weights = config.game.run.score_weights;
  const completed = state.run.objectives.filter((o) => o.completedAt !== null).length;
  return Math.max(
    0,
    completed * weights.task_completed +
      (config.game.run.tick_limit - state.tick) * weights.ticks_saved +
      Math.trunc(state.resources.credits / weights.credits_divisor) +
      state.resources.trust * weights.trust_multiplier,
  );
}
