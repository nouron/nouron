import { expect, test } from 'vitest';
import { config } from '../src/data.ts';
import { act } from '../src/rules/actions.ts';
import { advisorId, apTotal, capBonus } from '../src/rules/ap.ts';
import { newRun } from '../src/rules/newRun.ts';

// Owner 2027-01-02: the rank is the number, in the pool as in the field cap.
test('every rank adds one AP to the pool and one to the field cap', () => {
  let state = newRun(1n);
  const id = advisorId('engineer');
  state.advisors = [];
  const withoutAdvisor = apTotal(state);
  state.resources.credits = 5000;
  state.advisors = [{ personellId: id, rank: 1, activeTicks: 999, lockedUntilTick: null }];

  for (const rank of [1, 2, 3]) {
    expect(state.advisors[0]?.rank).toBe(rank);
    expect(apTotal(state) - withoutAdvisor).toBe(rank);
    expect(capBonus(state, 'engineer')).toBe(rank);
    if (rank < 3) {
      const result = act(state, { type: 'promote', personellId: id });
      if (!result.ok) throw new Error('promotion refused');
      state = result.state;
    }
  }
  expect(Object.keys(config.game.advisor.ap_per_rank)).toEqual(['1', '2', '3']);
});
