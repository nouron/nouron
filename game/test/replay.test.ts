import { describe, expect, it } from 'vitest';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

function play(state: GameState, action: Action): GameState {
  const result = act(state, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

describe('replaying a run', () => {
  it('rebuilds the same state from the seed and the logged actions, across Sols', () => {
    const moves: Action[] = [
      { type: 'hire', personellId: 35 },
      { type: 'repair', buildingId: 28, instanceId: 1 },
      { type: 'endSol' },
      { type: 'repair', buildingId: 27, instanceId: 1 },
      { type: 'endSol' },
    ];
    const played = moves.reduce(play, newRun(42n));
    expect(played.tick).toBe(2);

    const logged = played.actions.map((a) => a.action as Action);
    expect(logged.reduce(play, newRun(BigInt(played.seed)))).toEqual(played);
  });
});
