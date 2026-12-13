import { describe, expect, it } from 'vitest';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

function play(state: GameState, action: Action): GameState {
  const result = act(state, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

// SolController raises the Sol first and runs the tick for the new one.
describe('the Sol tick belongs to the new Sol', () => {
  it('lets a relocated Harvester produce at the end of the same Sol', () => {
    const state = newRun(42n);
    const tile = state.tiles.find((t) => t.isExplored && t.tileType.startsWith('regolith_'));
    const moved = play(state, { type: 'place', buildingId: 27, q: tile?.q ?? 0, r: tile?.r ?? 0 });
    expect(play(moved, { type: 'endSol' }).resources.regolith).toBeGreaterThan(moved.resources.regolith);
  });

  it('counts an event queued for the next Sol at once', () => {
    const state = newRun(42n);
    state.trustEvents.push({ tick: 1, type: 'research_level_up' });
    const without = play(newRun(42n), { type: 'endSol' });
    expect(play(state, { type: 'endSol' }).resources.trust).toBe(without.resources.trust + 1);
  });
});
