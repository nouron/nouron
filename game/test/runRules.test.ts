import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { BAR, HANGAR, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { advanceRun, failReason, opening, phase1Criteria } from '../src/rules/run.ts';
import type { GameState } from '../src/state.ts';
import { build, openTask } from './stateHelpers.ts';

const at = (change: (state: GameState) => void) => {
  const state = newRun(7n);
  change(state);
  return state;
};
const events = (state: GameState) => state.events.map((e) => e.event);

describe('when a run is lost', () => {
  it.each([
    ['trust 5 still stands', { trust: 5 }, null],
    ['trust 4 collapses', { trust: 4 }, 'trust_collapse'],
    ['debt 12000 still stands', { debt: 12000 }, null],
    ['debt 12001 does not', { debt: 12001 }, 'nexus_debt'],
    ['Sol 19 is in time for phase 1', { tick: 19 }, null],
    ['Sol 20 is too late for phase 1', { tick: 20 }, 'phase1_deadline'],
    ['Sol 99 in phase 2 goes on', { tick: 99, phase: 2 }, null],
    ['Sol 100 ends the run', { tick: 100, phase: 2 }, 'time_limit'],
  ] as const)('%s', (_, c: { trust?: number; debt?: number; tick?: number; phase?: number }, reason) => {
    const state = at((s) => {
      s.resources.trust = c.trust ?? 50;
      s.run.nexusDebt = c.debt ?? 0;
      s.tick = c.tick ?? 1;
      s.run.phase = c.phase ?? 1;
    });
    expect(failReason(state)).toBe(reason);
  });

  it.each<[string, (s: GameState) => void, string]>([
    [
      'trust_collapse',
      (s) => {
        s.resources.trust = 0;
      },
      'run.run_failed_trust',
    ],
    [
      'nexus_debt',
      (s) => {
        s.run.nexusDebt = 20000;
      },
      'run.run_failed_nexus_debt',
    ],
    [
      'phase1_deadline',
      (s) => {
        s.tick = 20;
      },
      'run.run_failed_phase1_deadline',
    ],
    [
      'time_limit',
      (s) => {
        [s.run.phase, s.tick] = [2, 100];
      },
      'run.run_failed_time',
    ],
  ])('ends with %s and says so', (reason, change, event) => {
    const state = at(change);
    advanceRun(state);
    expect(state.run).toMatchObject({ status: 'failed', failReason: reason, score: 0 });
    expect(events(state)).toContain(event);
  });

  it('warns once of low trust and of the closing phase 1 window', () => {
    const state = at((s) => {
      s.resources.trust = 9;
      s.tick = 17;
    });
    advanceRun(state);
    advanceRun(state);
    expect(events(state).filter((e) => e === 'run.nexus_trust_critical')).toHaveLength(1);
    expect(events(state).filter((e) => e === 'run.nexus_phase1_warning')).toHaveLength(1);
  });

  it('warns once before the Nexus debt reaches its limit', () => {
    const { nexus_debt_warning: warning, nexus_debt_fail_threshold: limit } = config.game.run;
    expect(warning).toBeLessThan(limit);
    const state = at((s) => {
      s.run.nexusDebt = warning - 1;
    });
    const warnings = () => events(state).filter((e) => e === 'run.nexus_debt_warning').length;
    advanceRun(state);
    expect(warnings()).toBe(0);
    state.run.nexusDebt = warning;
    advanceRun(state);
    advanceRun(state);
    expect(warnings()).toBe(1);
  });

  it('sends no debt warning once the limit is broken', () => {
    const state = at((s) => {
      s.run.nexusDebt = config.game.run.nexus_debt_fail_threshold + 1;
    });
    advanceRun(state);
    expect(events(state)).not.toContain('run.nexus_debt_warning');
  });
});

describe('phase 2', () => {
  const inPhase2 = (s: GameState, tick: number) => {
    s.tick = tick;
    s.run.phase = 2;
    s.run.phase2StartTick = 10;
  };

  it('two finished tasks win the run', () => {
    const state = at((s) => {
      inPhase2(s, 40);
      openTask(s, 'task_engineering_output', 1);
      openTask(s, 'task_research_lead', 0);
    });
    advanceRun(state);
    expect(state.run.status).toBe('completed');
    expect(events(state)).toContain('run.run_completed');
    expect(state.run.score).toBeGreaterThan(2000);
  });

  it('a victory counts before a debt that is too high, also late in phase 2', () => {
    const state = at((s) => {
      inPhase2(s, 65);
      s.run.nexusDebt = 12001;
      openTask(s, 'task_engineering_output', 1);
      openTask(s, 'task_research_lead', 0);
    });
    advanceRun(state);
    expect(state.run).toMatchObject({ status: 'completed', failReason: null });
  });

  it('announces the countdown at Sol 80', () => {
    const state = at((s) => {
      inPhase2(s, 80);
    });
    advanceRun(state);
    expect(events(state)).toContain('run.nexus_countdown_sol80');
  });
});

describe('phase 1', () => {
  it('counts each criterion and the path the colony opened with', () => {
    const state = newRun(7n);
    expect(phase1Criteria(state).map((c) => [c.key, c.current, c.target])).toEqual([
      ['cc_level', 1, 2],
      ['harvester', 1, 1],
      ['housing', 1, 1],
      ['agrardom', 0, 1],
      ['uplink', 0, 1],
      ['path_building', 0, 1],
      ['advisors', 0, 2],
    ]);
    expect(opening(state)).toBeNull();
    build(state, BAR, 1);
    build(state, HANGAR, 1);
    const place = (id: number, sol: number) => {
      Object.assign(state.buildings.find((b) => b.buildingId === id) ?? {}, { placedAtTick: sol });
    };
    place(BAR, 5);
    place(HANGAR, 3);
    expect(opening(state)).toBe('hangar');
    build(state, SCIENCELAB, 1);
    place(SCIENCELAB, 1);
    expect(opening(state)).toBe('sciencelab');
  });
});
