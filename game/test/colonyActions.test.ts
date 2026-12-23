import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { deepScan, salvageFind, stipend, teardown } from '../src/rules/colonyActions.ts';
import { completeFindFlight, FIND_MISSION, planFindFlight } from '../src/rules/findFlight.ts';
import { supplyCap } from '../src/rules/economy.ts';
import { COMMAND_CENTER, HANGAR, HOUSING, UPLINK_STATION } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

function refusal(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
}

const finds = config.game.finds;
const drone = config.ships.drone.id;
const corvette = config.ships.corvette.id;

/** A colony with one tile of the given find kind, explored; the first one the map has. */
function withFind(kind: string, scanned = false) {
  const state = newRun(7n);
  state.tick = 3;
  const tile = state.tiles.find((t) => t.eventType === kind);
  if (!tile) throw new Error(`no ${kind} on the map`);
  tile.isExplored = true;
  tile.isDeepScanned = scanned;
  return { state, tile };
}
const scan = (state: GameState, q: number, r: number) => {
  deepScan(state, q, r);
};
const salvage = (state: GameState, q: number, r: number) => {
  salvageFind(state, q, r);
};

describe('deep scan', () => {
  it('refuses missing, unexplored, empty and scanned tiles', () => {
    const { state, tile } = withFind('find_small');
    expect(
      refusal(() => {
        scan(state, 99, 99);
      }),
    ).toBe('tile_not_found');
    tile.isExplored = false;
    expect(
      refusal(() => {
        scan(state, tile.q, tile.r);
      }),
    ).toBe('not_explored');
    tile.isExplored = true;
    const empty = state.tiles.find((t) => t.eventType === null && t.isExplored);
    if (!empty) throw new Error('no explored empty tile');
    expect(
      refusal(() => {
        scan(state, empty.q, empty.r);
      }),
    ).toBe('no_signal');
    tile.isDeepScanned = true;
    expect(
      refusal(() => {
        scan(state, tile.q, tile.r);
      }),
    ).toBe('already_scanned');
  });

  it('costs the scan AP, which must be there', () => {
    const { state, tile } = withFind('find_small');
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(
      refusal(() => {
        scan(state, tile.q, tile.r);
      }),
    ).toBe('no_nav_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    scan(state, tile.q, tile.r);
    expect(tile.isDeepScanned).toBe(true);
    expect(state.apUsed.amount).toBe(finds.scan_ap);
    expect(state.events.at(-1)?.event).toBe('colony.tile_deep_scanned');
  });

  it('the first scan of a Sol is free with a high uplink, the next one is not', () => {
    const { state, tile } = withFind('find_small');
    build(state, UPLINK_STATION, finds.free_scan_uplink_level);
    scan(state, tile.q, tile.r);
    expect(state.apUsed.amount).toBe(0);
    const other = state.tiles.find((t) => t !== tile && t.eventType !== null && !t.isDeepScanned);
    if (!other) throw new Error('no second find');
    other.isExplored = true;
    scan(state, other.q, other.r);
    expect(state.apUsed.amount).toBe(finds.scan_ap);
  });
});

describe('salvage without a hangar', () => {
  it('refuses unscanned, empty, false, and flown-to finds, and with a hangar', () => {
    const { state, tile } = withFind('find_small');
    expect(
      refusal(() => {
        salvage(state, tile.q, tile.r);
      }),
    ).toBe('not_scanned');
    tile.isDeepScanned = true;
    build(state, HANGAR, 1);
    expect(
      refusal(() => {
        salvage(state, tile.q, tile.r);
      }),
    ).toBe('salvage_by_flight');
    state.buildings = state.buildings.filter((b) => b.buildingId !== HANGAR);
    state.missions.push({
      key: FIND_MISSION,
      state: 'active',
      target: { q: tile.q, r: tile.r },
    } as GameState['missions'][number]);
    expect(
      refusal(() => {
        salvage(state, tile.q, tile.r);
      }),
    ).toBe('find_in_flight');
    expect(
      refusal(() => {
        salvage(state, 99, 99);
      }),
    ).toBe('tile_not_found');
    const fake = withFind('find_false', true);
    expect(
      refusal(() => {
        salvage(fake.state, fake.tile.q, fake.tile.r);
      }),
    ).toBe('find_false');
    const empty = state.tiles.find((t) => t.eventType === null);
    if (!empty) throw new Error('no empty tile');
    empty.isDeepScanned = true;
    expect(
      refusal(() => {
        salvage(state, empty.q, empty.r);
      }),
    ).toBe('no_find');
  });

  it.each(['find_small', 'find_medium', 'find_large'] as const)('%s pays its Regolith and costs its AP', (kind) => {
    const { state, tile } = withFind(kind, true);
    const regolith = state.resources.regolith;
    salvage(state, tile.q, tile.r);
    expect(state.resources.regolith).toBe(regolith + finds.types[kind].rg);
    expect(state.apUsed.amount).toBe(finds.types[kind].ap);
    expect(tile).toMatchObject({ eventType: null, isDeepScanned: false });
    expect(state.events.at(-1)).toMatchObject({ event: 'colony.tile_salvaged', params: { rg: finds.types[kind].rg } });
  });

  it('needs the AP', () => {
    const { state, tile } = withFind('find_large', true);
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(
      refusal(() => {
        salvage(state, tile.q, tile.r);
      }),
    ).toBe('no_nav_ap');
  });
});

describe('find flights', () => {
  it('plans a flight to a scanned find a ship can carry', () => {
    const { state, tile } = withFind('find_small', true);
    const plan = planFindFlight(state, drone, tile.q, tile.r);
    expect(plan.target).toEqual({ q: tile.q, r: tile.r });
    expect(plan.distance).toBeGreaterThanOrEqual(1);
    expect(plan.ap).toBe(finds.flight.ap_cost);
    expect(plan.organics).toBe(plan.distance * finds.flight.organika_per_sol);
  });

  it('refuses unknown, unscanned, false, flown-to and too large finds', () => {
    const { state, tile } = withFind('find_small');
    const plan =
      (q: number | undefined, r: number | undefined, ship = drone) =>
      () => {
        planFindFlight(state, ship, q, r);
      };
    expect(refusal(plan(undefined, undefined))).toBe('invalid_target');
    expect(refusal(plan(tile.q, tile.r))).toBe('find_not_scanned');
    tile.isDeepScanned = true;
    expect(refusal(plan(tile.q, tile.r, corvette))).toBe('find_too_large');
    state.missions.push({
      key: FIND_MISSION,
      state: 'active',
      target: { q: tile.q, r: tile.r },
    } as GameState['missions'][number]);
    expect(refusal(plan(tile.q, tile.r))).toBe('find_in_flight');
    const fake = withFind('find_false', true);
    expect(
      refusal(() => {
        planFindFlight(fake.state, drone, fake.tile.q, fake.tile.r);
      }),
    ).toBe('invalid_target');
  });

  it('completing a flight brings the Regolith home and clears the tile; a lost or too large find stays', () => {
    const { state, tile } = withFind('find_medium', true);
    const regolith = state.resources.regolith;
    expect(completeFindFlight(state, { q: tile.q, r: tile.r }, corvette)).toBeNull();
    expect(completeFindFlight(state, { q: 99, r: 99 }, drone)).toBeNull();
    expect(completeFindFlight(state, { q: tile.q, r: tile.r }, drone)).toBe(finds.types.find_medium.rg);
    expect(state.resources.regolith).toBe(regolith + finds.types.find_medium.rg);
    expect(tile).toMatchObject({ eventType: null, isDeepScanned: false });
    expect(completeFindFlight(state, { q: tile.q, r: tile.r }, drone)).toBeNull();
  });
});

describe('stipend', () => {
  const tiers = config.game.stipend.tiers;

  it('costs the tier price and counts as a trust event of the next Sol', () => {
    const state = newRun(7n);
    stipend(state, 'medium');
    expect(state.resources.credits).toBe(3000 - tiers.medium.cost);
    expect(state.trustEvents.at(-1)).toEqual({ tick: state.tick + 1, type: tiers.medium.event_key });
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.stipend_purchased',
      params: { tier: 'medium', cost: tiers.medium.cost },
    });
  });

  it('allows one stipend per Sol of any tier, and none without the Credits or an unknown tier', () => {
    const state = newRun(7n);
    stipend(state, 'small');
    expect(
      refusal(() => {
        stipend(state, 'large');
      }),
    ).toBe('stipend_already_used');
    state.tick += 1;
    state.resources.credits = tiers.small.cost - 1;
    expect(
      refusal(() => {
        stipend(state, 'small');
      }),
    ).toBe('stipend_no_credits');
    expect(
      refusal(() => {
        stipend(state, 'huge');
      }),
    ).toBe('invalid_tier');
  });
});

describe('teardown', () => {
  it('lowers a building by one level, repairs it and clears the site on level 0', () => {
    const state = newRun(7n);
    build(state, HOUSING, 2);
    const house = state.buildings.find((b) => b.buildingId === HOUSING);
    if (!house) throw new Error('no housing');
    Object.assign(house, { statusPoints: 3, apSpent: 4, tileX: 1, tileY: 0 });
    teardown(state, HOUSING, 1);
    expect(house).toMatchObject({ level: 1, apSpent: 0, tileX: 1, tileY: 0 });
    expect(house.statusPoints).toBeGreaterThan(3);
    teardown(state, HOUSING, 1);
    expect(house).toMatchObject({ level: 0, tileX: null, tileY: null, pendingUntilTick: null, outageUntilTick: null });
  });

  it('lost housing lowers the colonists at once', () => {
    const state = newRun(7n);
    build(state, HOUSING, 3);
    state.resources.supply = supplyCap(state);
    const before = state.resources.supply;
    teardown(state, HOUSING, 1);
    expect(state.resources.supply).toBeLessThan(before);
    expect(state.resources.supply).toBe(supplyCap(state));
  });

  it('refuses unknown instances, unplaced sites and the last level of the command center', () => {
    const state = newRun(7n);
    expect(
      refusal(() => {
        teardown(state, HOUSING, 5);
      }),
    ).toBe('instance_not_found');
    build(state, 41, 0);
    expect(
      refusal(() => {
        teardown(state, 41, 1);
      }),
    ).toBe('not_placed');
    const cc = state.buildings.find((b) => b.buildingId === COMMAND_CENTER);
    if (!cc) throw new Error('no command center');
    cc.level = 1;
    expect(
      refusal(() => {
        teardown(state, COMMAND_CENTER, 1);
      }),
    ).toBe('min_level');
    cc.level = 3;
    teardown(state, COMMAND_CENTER, 1);
    expect(cc.level).toBe(2);
  });
});
