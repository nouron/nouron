import { describe, expect, it } from 'vitest';
import { act } from '../src/rules/actions.ts';
import { HOUSING } from '../src/rules/ids.ts';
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

  it('pays nothing for a building that is already on level 1', () => {
    const worn = (hub: number): GameState => {
      const state = withHub(hub);
      for (const b of state.buildings) b.statusPoints = b.buildingId === 53 ? 20 : b.statusPoints;
      const housing = state.buildings.find((b) => b.buildingId === HOUSING);
      if (!housing) throw new Error('no housing');
      housing.statusPoints = 0.1;
      return state;
    };
    expect(solRegolith(worn(3))).toBe(solRegolith(worn(2)));
  });
});
