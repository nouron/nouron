import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { HANGAR } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { train, yieldFactor } from '../src/rules/training.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const rules = config.path_depth;
const refusal = (state: GameState, family: string, ap: number): string => {
  try {
    train(state, family, ap);
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};
const withHangar = (level: number) => {
  const state = newRun(7n);
  build(state, HANGAR, level);
  return state;
};

describe('yield factor', () => {
  it('is 1 untrained and grows by a fixed step per level of the mission family', () => {
    const state = newRun(7n);
    expect(yieldFactor(state, 'mission_recon_flight')).toBe(1);
    state.training.push({ family: 'exploration', level: 3, apSpent: 0 });
    expect(yieldFactor(state, 'mission_recon_flight')).toBeCloseTo(1 + 3 * rules.yield_per_level);
    expect(yieldFactor(state, 'mission_supply_run')).toBe(1);
    expect(yieldFactor(state, 'no_such_mission')).toBe(1);
  });
});

describe('training', () => {
  it('refuses bad AP amounts, unknown families and families the hangar has not opened', () => {
    const state = withHangar(1);
    expect(refusal(state, 'exploration', 0)).toBe('invalid_ap');
    expect(refusal(state, 'exploration', 1.5)).toBe('invalid_ap');
    expect(refusal(state, 'cooking', 1)).toBe('unknown_entity');
    expect(refusal(state, 'protection', 1)).toBe('training_locked');
  });

  it('spends AP into the first level, capped per Sol, and levels up when the AP are full', () => {
    const state = withHangar(1);
    const need = rules.levelup_ap.mission_family[1];
    train(state, 'exploration', 1);
    expect(state.training).toEqual([{ family: 'exploration', level: 0, apSpent: 1 }]);
    expect(state.apUsed.amount).toBe(1);
    expect(state.events.at(-1)?.event).toBe('colony.pathdepth_invested');
    // the daily cap allows one AP per Sol for this family
    expect(refusal(state, 'exploration', 1)).toBe('training_ap_cap');
    for (let sol = 0; sol < need - 1; sol++) {
      state.tick += 1;
      train(state, 'exploration', 1);
    }
    expect(state.training[0]).toMatchObject({ level: 1, apSpent: 0 });
  });

  it('stops at the level the hangar allows and needs free AP', () => {
    const state = withHangar(1);
    state.training.push({ family: 'exploration', level: 2, apSpent: 0 });
    expect(refusal(state, 'exploration', 1)).toBe('building_level_cap');
    state.training[0] = { family: 'exploration', level: rules.max_level, apSpent: 0 };
    expect(refusal(state, 'exploration', 1)).toBe('max_level');
    const poor = withHangar(1);
    poor.apUsed = { tick: poor.tick, amount: 999 };
    expect(refusal(poor, 'exploration', 1)).toBe('insufficient_ap');
  });
});
