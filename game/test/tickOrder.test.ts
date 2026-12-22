// The order of the phases inside one Sol, and what each books, with fixed values.
import { describe, expect, it } from 'vitest';
import { advisorId } from '../src/rules/ap.ts';
import { dispatch } from '../src/rules/hangar.ts';
import { HANGAR } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { phase1Criteria } from '../src/rules/run.ts';
import { economyTick } from '../src/rules/tick.ts';
import { build, hire } from './stateHelpers.ts';

describe('credits and upkeep', () => {
  it('the subsidy arrives before the advisors are paid', () => {
    const state = newRun(7n);
    hire(state, advisorId('engineer'), 3);
    state.resources.credits = 0;
    const debt = state.run.nexusDebt;
    economyTick(state);
    // subsidy 50, a rank-3 advisor costs 35
    expect(state.resources.credits).toBe(15);
    expect(state.run.nexusDebt).toBe(debt);
  });

  it('what the colony cannot pay becomes Nexus debt', () => {
    const state = newRun(7n);
    for (const key of ['engineer', 'scientist', 'pilot'] as const) hire(state, advisorId(key), 3);
    state.resources.credits = 0;
    const debt = state.run.nexusDebt;
    economyTick(state);
    expect(state.resources.credits).toBe(0);
    expect(state.run.nexusDebt).toBe(debt + 105 - 50);
  });
});

describe('a mission that comes home', () => {
  it('counts for the trust of the same Sol', () => {
    for (let seed = 1n; seed < 40n; seed++) {
      const state = newRun(seed);
      build(state, HANGAR, 2);
      state.ships.push({
        id: 1,
        shipId: 47,
        bay: 1,
        state: 'docked',
        statusPoints: 20,
        apSpent: 0,
        deliverAtTick: null,
        pendingUntilTick: null,
      });
      state.resources.organics = 100;
      dispatch(state, { bay: 1, missionKey: 'mission_aid_transport', difficulty: 'easy' });
      state.tick += 3;
      economyTick(state);
      if (state.missions[0]?.succeeded !== true) continue;
      // one point each for encounter_won and well_fed
      expect(state.trustParts?.events).toBe(2);
      return;
    }
    throw new Error('no seed brought the mission home');
  });
});

describe('phase 1 advisors', () => {
  it('a locked advisor does not count', () => {
    const state = newRun(7n);
    hire(state, advisorId('engineer'), 1);
    hire(state, advisorId('scientist'), 1, state.tick + 1);
    const advisors = () => phase1Criteria(state).find((c) => c.key === 'advisors')?.current;
    expect(advisors()).toBe(1);
    state.tick += 2;
    expect(advisors()).toBe(2);
  });
});
