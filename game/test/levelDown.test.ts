import { describe, expect, it } from 'vitest';
import { act } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

// PHP reads the security hub levels once before the decay loop (GameTick::securityHubLevels).
function withHub(level: number): GameState {
  const state = newRun(1n);
  const [template] = state.buildings;
  if (!template) throw new Error('no start buildings');
  state.buildings.push({ ...template, buildingId: 53, level, statusPoints: 0.1, tileX: null, tileY: null });
  return state;
}

function solRegolith(state: GameState): number {
  const result = act(state, { type: 'endSol' });
  if (!result.ok) throw new Error(result.error);
  return result.state.resources.regolith;
}

describe('recycling', () => {
  it('still happens for the hub that drops below the recycling level itself', () => {
    // Level 3 recycles 10 % of 80 Regolith, level 2 nothing.
    expect(solRegolith(withHub(3)) - solRegolith(withHub(2))).toBe(8);
  });
});
