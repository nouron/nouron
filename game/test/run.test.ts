import { describe, expect, it } from 'vitest';
import { act } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import { advanceRun, phase1Criteria, selectObjectives } from '../src/rules/run.ts';
import type { GameState } from '../src/state.ts';

function building(state: GameState, buildingId: number, level: number): void {
  const template = state.buildings[0];
  if (!template) throw new Error('no start buildings');
  const existing = state.buildings.find((b) => b.buildingId === buildingId);
  if (existing) existing.level = level;
  else state.buildings.push({ ...template, buildingId, level, tileX: null, tileY: null });
}

function phase1Done(): GameState {
  const state = newRun(5n);
  building(state, 25, 2);
  for (const id of [41, 54, 52]) building(state, id, 1);
  state.advisors = [35, 92].map((personellId) => ({ personellId, rank: 1, activeTicks: 0, lockedUntilTick: null }));
  return state;
}

const names = (state: GameState) => state.events.map((e) => e.event);

describe('objective draw', () => {
  // Fixed draws: saved runs and the opening-specific pools depend on them.
  it.each<[string, string | null, string[]]>([
    ['0', null, ['task_colony_prosperity', 'task_expedition_coverage', 'task_cantina_circle']],
    ['0', 'sciencelab', ['task_colony_prosperity', 'task_research_lead', 'task_engineering_output']],
    ['0', 'hangar', ['task_colony_prosperity', 'task_expedition_coverage', 'task_engineering_output']],
    ['0', 'bar', ['task_colony_prosperity', 'task_cantina_circle', 'task_nexus_repayment']],
    ['1', null, ['task_nexus_delivery', 'task_research_lead', 'task_mission_variety']],
    ['1', 'sciencelab', ['task_nexus_delivery', 'task_research_lead', 'task_self_sufficiency']],
  ])('seed %s with opening %s draws the same cards', (seed, opening, expected) => {
    expect(selectObjectives(BigInt(seed), opening)).toEqual(expected);
  });

  it('draws three different cards for any seed and opening', () => {
    for (const seed of [2n, 99n, 31337n])
      for (const opening of [null, 'sciencelab', 'hangar', 'bar']) {
        const cards = selectObjectives(seed, opening);
        expect(cards).toHaveLength(3);
        expect(new Set(cards).size).toBe(3);
      }
  });
});

describe('run progress after a Sol', () => {
  it('moves to phase 2 and draws objectives once the basics stand', () => {
    const state = phase1Done();
    state.tick = 9;
    advanceRun(state);
    expect(state.run).toMatchObject({ status: 'active', phase: 2, phase2StartTick: 9 });
    expect(state.run.objectives.map((o) => o.taskKey)).toEqual(selectObjectives(5n, 'bar'));
    expect(state.run.objectives.every((o) => o.target > 0)).toBe(true);
    expect(names(state)).toContain('run.phase1_complete');
  });

  it('stays in phase 1 while a criterion is open', () => {
    const state = phase1Done();
    state.advisors.pop();
    advanceRun(state);
    expect(state.run.phase).toBe(1);
    expect(phase1Criteria(state).filter((c) => !c.done)).toEqual([
      { key: 'advisors', current: 1, target: 2, done: false },
    ]);
  });

  it('warns once before the phase 1 deadline, then fails at it', () => {
    const state = newRun(1n);
    state.tick = 17;
    advanceRun(state);
    state.tick = 18;
    advanceRun(state);
    expect(names(state).filter((n) => n === 'run.nexus_phase1_warning')).toHaveLength(1);
    state.tick = 20;
    advanceRun(state);
    expect(state.run).toMatchObject({ status: 'failed', failReason: 'phase1_deadline' });
    expect(names(state)).toContain('run.run_failed_phase1_deadline');
  });

  it.each<[string, (state: GameState) => void]>([
    ['trust_collapse', (s) => (s.resources.trust = 4)],
    ['nexus_debt', (s) => (s.run.nexusDebt = 12001)],
    [
      'time_limit',
      (s) => {
        s.tick = 100;
        s.run.phase = 2;
      },
    ],
  ])('fails with %s', (reason, change) => {
    const state = newRun(1n);
    change(state);
    advanceRun(state);
    expect(state.run.failReason).toBe(reason);
  });

  it('ends a neglected run through endSol, after which nothing can be done', () => {
    let state = newRun(1n);
    for (let sol = 0; sol < 25 && state.run.status === 'active'; sol++) {
      const result = act(state, { type: 'endSol' });
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    }
    // Without a farm the colony starves before the phase 1 deadline is reached.
    expect(state.run).toMatchObject({ status: 'failed', failReason: 'trust_collapse' });
    expect(state.tick).toBeLessThan(20);
    expect(act(state, { type: 'endSol' })).toEqual({ ok: false, error: 'run_not_started' });
  });
});

describe('winning', () => {
  it('completes the run once two tasks are done, and scores it', () => {
    const state = newRun(5n);
    state.tick = 40;
    const done = (taskKey: string) => ({ taskKey, target: 1, current: 1, streak: 0, best: 0, completedAt: 39 });
    Object.assign(state.run, { phase: 2, phase2StartTick: 20, objectives: [done('a'), done('b')] });
    state.resources.credits = 1234;
    state.resources.trust = 60;
    advanceRun(state);
    expect(state.run).toMatchObject({ status: 'completed', failReason: null, score: 2000 + 600 + 123 + 300 });
    expect(names(state)).toContain('run.run_completed');
  });
});
