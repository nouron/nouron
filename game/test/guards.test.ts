import { describe, expect, it } from 'vitest';
import { act } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave, SaveError } from '../src/state.ts';
import { memoryStore } from '../src/store.ts';

const repair = { type: 'repair', buildingId: 25, instanceId: 1 } as const;

describe('what the PHP server rejected before the rules ran', () => {
  it('refuses actions on a finished run', () => {
    const state = newRun(1n);
    state.run.status = 'failed';
    expect(act(state, repair)).toEqual({ ok: false, error: 'run_not_started' });
  });

  it.each([0, -3, 1.5, 21])('refuses to invest %s AP', (ap) => {
    expect(act(newRun(1n), { type: 'invest', buildingId: 25, instanceId: 1, ap })).toEqual({
      ok: false,
      error: 'invalid_ap',
    });
  });

  it('refuses a negative seed', () => {
    expect(() => newRun(-1n)).toThrow(RangeError);
  });
});

describe('a tampered or damaged save', () => {
  const broken = (change: (state: ReturnType<typeof newRun>) => void) => {
    const state = newRun(1n);
    change(state);
    return () => parseSave(state);
  };

  it.each<[string, (state: ReturnType<typeof newRun>) => void]>([
    ['an unknown building', (s) => Object.assign(s.buildings[0] ?? {}, { buildingId: 999 })],
    ['a fraction of an AP', (s) => (s.apUsed.amount = 0.5)],
    ['negative resources', (s) => (s.resources.regolith = -1)],
    ['a building twice', (s) => s.buildings.push(...s.buildings.slice(0, 1).map((b) => ({ ...b })))],
    [
      'an advisor twice',
      (s) =>
        s.advisors.push(...[1, 2].map(() => ({ personellId: 35, rank: 1, activeTicks: 0, lockedUntilTick: null }))),
    ],
    ['an unknown advisor', (s) => s.advisors.push({ personellId: 1, rank: 1, activeTicks: 0, lockedUntilTick: null })],
    [
      'an advisor rank that does not exist',
      (s) => s.advisors.push({ personellId: 35, rank: 9, activeTicks: 0, lockedUntilTick: null }),
    ],
  ])('rejects %s', (_, change) => {
    expect(broken(change)).toThrow(SaveError);
  });

  it('reports unreadable JSON as SaveError', async () => {
    await expect(memoryStore('{').load()).rejects.toThrow(SaveError);
  });
});
