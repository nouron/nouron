// Upgrade costs (owner 2026-12-30/31): Command Center, then focus buildings, then the rest; dearer per level in AP only.
import { describe, expect, it } from 'vitest';
import { act } from '../src/rules/actions.ts';
import { levelupAp, levelupRegolith } from '../src/rules/economy.ts';
import { BAR, BIO_FACILITY, COMMAND_CENTER, HANGAR, HOUSING, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { build } from './stateHelpers.ts';

const MONUMENT = 50;
const levels = [1, 2, 3, 4, 5];

describe('AP of an upgrade', () => {
  it('rises by four per level for the Command Center', () => {
    expect(levels.slice(1).map((level) => levelupAp(COMMAND_CENTER, level))).toEqual([8, 12, 16, 20]);
  });

  it.each([HOUSING, BIO_FACILITY])('starts at four and rises by one for building %d', (id) => {
    expect(levels.map((level) => levelupAp(id, level))).toEqual([4, 5, 6, 7, 8]);
  });

  it.each([SCIENCELAB, HANGAR, BAR])('starts at five and rises by two for focus building %d', (id) => {
    expect(levels.map((level) => levelupAp(id, level))).toEqual([5, 7, 9, 11, 13]);
  });

  it('stays below the Command Center at every level', () => {
    for (const level of levels.slice(1)) {
      expect(levelupAp(SCIENCELAB, level)).toBeLessThan(levelupAp(COMMAND_CENTER, level));
    }
  });

  it('leaves the monument and the Regolith as they were', () => {
    expect(levelupAp(MONUMENT, 1)).toBe(8);
    expect(levels.map((level) => levelupRegolith(SCIENCELAB, level))).toEqual([25, 25, 25, 25, 25]);
    expect(levels.slice(1).map((level) => levelupRegolith(COMMAND_CENTER, level))).toEqual([60, 90, 120, 150]);
  });

  it('is what the player really pays for the second level', () => {
    let state = newRun(1n);
    build(state, COMMAND_CENTER, 2);
    const farm = () => state.buildings.find((b) => b.buildingId === BIO_FACILITY);
    build(state, BIO_FACILITY, 1);
    state.resources.supply = 100;
    state.resources.regolith = 100;
    let paid = 0;
    while (farm()?.level === 1 && paid < 20) {
      state.apUsed = { tick: state.tick, amount: 0 };
      const result = act(state, { type: 'invest', buildingId: BIO_FACILITY, instanceId: 1, ap: 1 });
      if (!result.ok) throw new Error(result.error);
      state = result.state;
      state.tick++;
      paid++;
    }
    expect(paid).toBe(5);
  });
});
