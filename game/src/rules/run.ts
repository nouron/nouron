// Run progress after a Sol: phase 1, objective draw, fail states.
import { isLocked } from './ap.ts';
import { config } from '../data.ts';
import { type PlainEvent, record } from '../events.ts';
import { crc32 } from '../rng.ts';
import { dropSupplies } from './map.ts';
import type { GameState } from '../state.ts';
import { levelOf } from './economy.ts';
import { nexusRequests } from './nexusRequests.ts';
import { nexusCheckpoint, score, updateObjectives } from './objectives.ts';
import { BAR, BIO_FACILITY, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB, UPLINK_STATION } from './ids.ts';

const OPENINGS = new Map([
  [SCIENCELAB, 'sciencelab'],
  [HANGAR, 'hangar'],
  [BAR, 'bar'],
]);

interface Task {
  category?: string;
  horizon?: string;
  opening?: string;
  target?: number;
}

const tasks: Partial<Record<string, Task>> = config.game.run.tasks;

export interface Criterion {
  key: string;
  current: number;
  target: number;
  done: boolean;
}

export function phase1Criteria(state: GameState): Criterion[] {
  const standing = (id: number) => state.buildings.some((b) => b.buildingId === id && b.level >= 1);
  const criterion = (key: string, current: number, target: number) => ({
    key,
    current,
    target,
    done: current >= target,
  });
  return [
    criterion('cc_level', Math.min(levelOf(state, COMMAND_CENTER), 2), 2),
    criterion('harvester', standing(HARVESTER) ? 1 : 0, 1),
    criterion('housing', standing(HOUSING) ? 1 : 0, 1),
    criterion('agrardom', standing(BIO_FACILITY) ? 1 : 0, 1),
    criterion('uplink', standing(UPLINK_STATION) ? 1 : 0, 1),
    criterion('path_building', [...OPENINGS.keys()].some(standing) ? 1 : 0, 1),
    criterion('advisors', Math.min(state.advisors.filter((a) => !isLocked(state, a)).length, 2), 2),
  ];
}

/** The path the colony opened with: its first standing path building. */
export function opening(state: GameState): string | null {
  const [first] = state.buildings
    .filter((b) => OPENINGS.has(b.buildingId) && b.level >= 1)
    .sort(
      (a, b) =>
        (a.placedAtTick ?? Number.MAX_SAFE_INTEGER) - (b.placedAtTick ?? Number.MAX_SAFE_INTEGER) ||
        a.buildingId - b.buildingId,
    );
  return (first && OPENINGS.get(first.buildingId)) ?? null;
}

/** Three cards: at least one medium and one long one, at most one about the economy. */
export function selectObjectives(seed: bigint, pathOpening: string | null): string[] {
  const ranked = [...new Set(config.game.run.task_pool)].sort(
    (a, b) => crc32(`${seed.toString()}|${a}`) - crc32(`${seed.toString()}|${b}`),
  );
  const selected: string[] = [];
  const fits = (key: string) =>
    selected.length < 3 &&
    !selected.includes(key) &&
    !(tasks[key]?.category === 'economy' && selected.some((s) => tasks[s]?.category === 'economy'));

  let candidates = ranked;
  if (pathOpening !== null) {
    const own = ranked.find((key) => tasks[key]?.opening === pathOpening);
    if (own !== undefined) selected.push(own);
    candidates = ranked.filter((key) => tasks[key]?.opening === undefined);
  }
  for (const horizon of ['medium', 'long']) {
    if (selected.some((key) => tasks[key]?.horizon === horizon)) continue;
    const next = candidates.find((key) => tasks[key]?.horizon === horizon && fits(key));
    if (next !== undefined) selected.push(next);
  }
  for (const key of candidates) if (fits(key)) selected.push(key);
  return ranked.filter((key) => selected.includes(key));
}

const emitOnce = (state: GameState, event: PlainEvent): void => {
  if (!state.events.some((e) => e.event === event)) record(state, event);
};

export function failReason(state: GameState): string | null {
  const rules = config.game.run;
  if (state.resources.trust < rules.trust_fail_threshold) return 'trust_collapse';
  if (state.run.nexusDebt > rules.nexus_debt_fail_threshold) return 'nexus_debt';
  if (state.run.phase === 1 && state.tick >= rules.phase1_deadline_sol) return 'phase1_deadline';
  return state.tick >= rules.tick_limit ? 'time_limit' : null;
}

const FAIL_EVENTS: Partial<Record<string, PlainEvent>> = {
  trust_collapse: 'run.run_failed_trust',
  nexus_debt: 'run.run_failed_nexus_debt',
  phase1_deadline: 'run.run_failed_phase1_deadline',
};

function end(state: GameState, status: 'completed' | 'failed', reason: string | null): void {
  state.run.status = status;
  state.run.failReason = reason;
  state.run.score = score(state);
  record(state, status === 'completed' ? 'run.run_completed' : (FAIL_EVENTS[reason ?? ''] ?? 'run.run_failed_time'));
}

/** Phase 2 after a Sol; true when the run is won. A victory counts before every way to fail (owner 2026-12-29). */
function phase2(state: GameState): boolean {
  const rules = config.game.run;
  updateObjectives(state);
  nexusCheckpoint(state);
  nexusRequests(state);
  if (state.tick >= rules.tick_limit - rules.countdown_sols_before_limit) emitOnce(state, 'run.nexus_countdown_sol80');
  if (state.run.objectives.filter((o) => o.completedAt !== null).length < 2) return false;
  end(state, 'completed', null);
  return true;
}

/** Runs after the Sol tick, on the new Sol. */
export function advanceRun(state: GameState): void {
  const rules = config.game.run;
  if (state.run.phase === 1) {
    if (phase1Criteria(state).every((c) => c.done)) {
      state.run.phase = 2;
      state.run.phase2StartTick = state.tick;
      state.run.objectives = selectObjectives(BigInt(state.seed), opening(state)).map((taskKey) => ({
        taskKey,
        target: tasks[taskKey]?.target ?? 1,
        current: 0,
        streak: 0,
        best: 0,
        completedAt: null,
      }));
      record(state, 'run.phase1_complete');
      dropSupplies(state);
      record(state, 'run.nexus_supply_drop');
    } else if (state.tick >= rules.phase1_warning_sol) {
      emitOnce(state, 'run.nexus_phase1_warning');
    }
  }
  if (state.run.phase === 2 && phase2(state)) return;

  const trust = state.resources.trust;
  if (trust < rules.trust_warning.nexus_warning && trust >= rules.trust_fail_threshold) {
    emitOnce(state, 'run.nexus_trust_critical');
  }
  const debt = state.run.nexusDebt;
  if (debt >= rules.nexus_debt_warning && debt <= rules.nexus_debt_fail_threshold) {
    emitOnce(state, 'run.nexus_debt_warning');
  }
  const reason = failReason(state);
  if (reason !== null) end(state, 'failed', reason);
}
