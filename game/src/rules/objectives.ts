// Port of the phase 2 part of RunProgressService: task progress, Nexus checkpoints, score.
import { config } from '../data.ts';
import { reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { organicsBalance } from './tick.ts';

type Objective = GameState['run']['objectives'][number];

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

const happened = (state: GameState, event: string): number => state.events.filter((e) => e.event === event).length;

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

function lockAdvisor(state: GameState, sols: number): void {
  const free = state.advisors.filter((a) => a.lockedUntilTick === null || a.lockedUntilTick < state.tick);
  if (free.length === 0) return;
  const seed = reduceSeed(BigInt(state.seed)) + 7907n + BigInt(state.tick) * 337n;
  const advisor = free[seededInt(seed, 0, free.length - 1)];
  if (advisor) advisor.lockedUntilTick = state.tick + sols;
}

interface Checkpoint {
  requirements: number[];
  event: string;
  advisor_lock_sols?: number;
}

export function nexusCheckpoint(state: GameState): void {
  const checkpoints: Partial<Record<string, Checkpoint>> = config.game.run.nexus_checkpoints;
  const checkpoint = checkpoints[String(state.tick - (state.run.phase2StartTick ?? state.tick))];
  if (!checkpoint || happened(state, checkpoint.event) > 0 || meetsLadder(state, checkpoint.requirements)) return;
  state.events.push({ tick: state.tick, event: checkpoint.event, area: 'run' });
  const lock = checkpoint.advisor_lock_sols ?? 0;
  if (lock > 0) lockAdvisor(state, lock);
}

export function score(state: GameState): number {
  if (state.run.status === 'failed') return 0;
  // PHP calculateScore() has these weights written out; it does not read game.run.score_weights.
  const completed = state.run.objectives.filter((o) => o.completedAt !== null).length;
  return Math.max(
    0,
    completed * 1000 +
      (config.game.run.tick_limit - state.tick) * 10 +
      Math.trunc(state.resources.credits / 10) +
      state.resources.trust * 5,
  );
}
