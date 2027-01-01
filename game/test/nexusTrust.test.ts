// What the player decided for the Nexus stays in the colonists' memory until the run ends (T71).
import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { requestShip } from '../src/rules/hangar.ts';
import { COMMAND_CENTER, HANGAR, SECURITY_HUB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { nextTrust, trustBreakdown } from '../src/rules/tick.ts';
import { stateSchema } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const DRONE = 85;
const cost = config.game.trust.nexus_credit;

/** Level-3 hangar, level-2 command center, money and food. */
function colony() {
  const state = newRun(7n);
  state.tick = 10;
  build(state, HANGAR, 3);
  build(state, COMMAND_CENTER, 2);
  Object.assign(state.resources, { credits: 5000, organics: 100 });
  return state;
}

function withCredit(ships = 1) {
  const state = colony();
  for (let i = 0; i < ships; i++) requestShip(state, { shipId: DRONE, nexusCredit: true, consulAp: 0 });
  return state;
}

describe('a ship on Nexus credit', () => {
  it('costs Trust from the next Sol until the run ends', () => {
    const state = withCredit();
    const before = trustBreakdown(state);
    expect(before.nexus).toBe(0);
    for (const sols of [1, 2, 50]) {
      const later = trustBreakdown({ ...state, tick: state.tick + sols });
      expect(later.nexus).toBe(cost);
      expect(later.events).toBe(0);
    }
  });

  it('counts every ship, also two on the same Sol', () => {
    const state = withCredit(2);
    expect(trustBreakdown({ ...state, tick: state.tick + 1 }).nexus).toBe(2 * cost);
  });

  it('is part of the forecast for the next Sol', () => {
    const paid = colony();
    requestShip(paid, { shipId: DRONE, nexusCredit: false, consulAp: 0 });
    expect(nextTrust(withCredit()) - nextTrust(paid)).toBe(cost);
  });

  it('is not softened by the security hub', () => {
    const state = withCredit();
    build(state, SECURITY_HUB, 1);
    expect(trustBreakdown({ ...state, tick: state.tick + 1 }).nexus).toBe(cost);
  });

  it('still loads a save without the source', () => {
    const state = withCredit();
    const old = { ...state, trustParts: { base: 50, buildings: 0, research: 0, events: 0, hunger: 0, total: 50 } };
    expect(stateSchema.parse(old).trustParts?.nexus).toBe(0);
  });
});
