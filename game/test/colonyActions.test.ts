import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { deepScan, salvageFind, stipend, teardown } from '../src/rules/colonyActions.ts';
import { deliverSalvage, FIND_MISSION, planFindFlight } from '../src/rules/findFlight.ts';
import { dispatch, hangarMissions } from '../src/rules/hangar.ts';
import { economyTick } from '../src/rules/tick.ts';
import { findAction } from '../src/api/colony.ts';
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

const KINDS = ['find_small', 'find_medium', 'find_large'] as const;

describe('salvage by hand', () => {
  it('refuses unscanned, empty, false and flown-to finds', () => {
    const { state, tile } = withFind('find_small');
    const dig = (s: GameState, q: number, r: number) =>
      refusal(() => {
        salvage(s, q, r);
      });
    expect(dig(state, tile.q, tile.r)).toBe('not_scanned');
    tile.isDeepScanned = true;
    state.missions.push({
      key: FIND_MISSION,
      state: 'active',
      target: { q: tile.q, r: tile.r },
    } as GameState['missions'][number]);
    expect(dig(state, tile.q, tile.r)).toBe('find_in_flight');
    expect(dig(state, 99, 99)).toBe('tile_not_found');
    const fake = withFind('find_false', true);
    expect(dig(fake.state, fake.tile.q, fake.tile.r)).toBe('find_false');
    const empty = state.tiles.find((t) => t.eventType === null);
    if (!empty) throw new Error('no empty tile');
    empty.isDeepScanned = true;
    expect(dig(state, empty.q, empty.r)).toBe('no_find');
  });

  it.each(KINDS)('%s takes several loads, and each one arrives on the next Sol', (kind) => {
    const { state, tile } = withFind(kind, true);
    const { rg, load, ap } = finds.types[kind];
    expect(rg).toBeGreaterThan(load);
    const { regolith, organics } = state.resources;
    salvage(state, tile.q, tile.r);
    expect(state.apUsed.amount).toBe(ap);
    expect(state.resources.regolith).toBe(regolith);
    expect(state.salvageDue).toBe(load);
    expect(state.resources.organics).toBe(organics - finds.organika);
    expect(tile).toMatchObject({ eventType: kind, isDeepScanned: true, findAmount: rg - load });

    deliverSalvage(state);
    expect(state.resources.regolith).toBe(regolith + load);
    expect(state.salvageDue).toBe(0);
    expect(state.events.at(-1)).toMatchObject({ event: 'colony.tile_salvaged', params: { rg: load } });
    const events = state.events.length;
    deliverSalvage(state);
    expect(state.events).toHaveLength(events);
  });

  it('clears the tile with the last load and never brings more than is there', () => {
    const { state, tile } = withFind('find_small', true);
    tile.findAmount = 1;
    salvage(state, tile.q, tile.r);
    expect(state.salvageDue).toBe(1);
    expect(tile).toMatchObject({ eventType: null, isDeepScanned: false, findAmount: null });
  });

  it('is delivered by the Sol change and still works with a hangar', () => {
    const { state, tile } = withFind('find_large', true);
    build(state, HANGAR, 1);
    salvage(state, tile.q, tile.r);
    economyTick(state);
    expect(state.salvageDue).toBe(0);
    expect(state.events).toContainEqual(expect.objectContaining({ event: 'colony.tile_salvaged' }));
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

  it('needs the provisions', () => {
    const { state, tile } = withFind('find_small', true);
    state.resources.organics = finds.organika - 1;
    expect(
      refusal(() => {
        salvage(state, tile.q, tile.r);
      }),
    ).toBe('no_organika');
    expect(state.apUsed.amount).toBe(0);
    expect(tile.findAmount).toBeNull();
  });
});

describe('find flights', () => {
  /** A find and a hangar with this ship on the apron. */
  function withShip(kind: string, shipId: number) {
    const { state, tile } = withFind(kind, true);
    build(state, HANGAR, 2);
    state.resources.organics = 10;
    state.ships.push({
      id: state.nextShipId++,
      shipId,
      bay: 0,
      state: 'docked',
      statusPoints: 20,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: null,
    });
    const fly = () => {
      dispatch(state, { bay: 0, missionKey: FIND_MISSION, difficulty: 'normal', q: tile.q, r: tile.r });
    };
    return { state, tile, fly, ship: () => state.ships.find((s) => s.bay === 0) };
  }

  it('refuses unknown, unscanned, false and flown-to finds', () => {
    const { state, tile } = withFind('find_small');
    const plan = (s: GameState, q?: number, r?: number) =>
      refusal(() => {
        planFindFlight(s, q, r);
      });
    expect(plan(state)).toBe('invalid_target');
    expect(plan(state, tile.q, tile.r)).toBe('find_not_scanned');
    tile.isDeepScanned = true;
    expect(plan(state, tile.q, tile.r)).toBe('no error');
    state.missions.push({
      key: FIND_MISSION,
      state: 'active',
      target: { q: tile.q, r: tile.r },
    } as GameState['missions'][number]);
    expect(plan(state, tile.q, tile.r)).toBe('find_in_flight');
    const fake = withFind('find_false', true);
    expect(plan(fake.state, fake.tile.q, fake.tile.r)).toBe('invalid_target');
  });

  it.each(KINDS)('the drone brings one load of a %s at once, cheaper than by hand', (kind) => {
    const { state, tile, fly, ship } = withShip(kind, drone);
    const { rg, load, ap } = finds.types[kind];
    expect(finds.flight.ap_cost).toBeLessThan(ap);
    const regolith = state.resources.regolith;
    fly();
    expect(state.resources.regolith).toBe(regolith + load);
    expect(state.apUsed.amount).toBe(finds.flight.ap_cost);
    expect(state.resources.organics).toBe(10 - finds.organika);
    expect(tile.findAmount).toBe(rg - load);
    expect(ship()).toMatchObject({ state: 'docked', statusPoints: 20 - config.ships.drone.wear_per_sol });
    expect(state.missions.at(-1)).toMatchObject({ key: FIND_MISSION, state: 'completed', succeeded: true });
    expect(state.events.at(-1)).toMatchObject({
      event: 'hangar.mission_completed',
      params: { rewards: { regolith: load } },
    });
    fly();
    expect(state.resources.regolith).toBe(regolith + 2 * load);
  });

  it.each(KINDS)('the freighter is back on the next Sol with all of a %s', (kind) => {
    const { state, tile, fly, ship } = withShip(kind, config.ships.freighter.id);
    const regolith = state.resources.regolith;
    fly();
    expect(state.resources.regolith).toBe(regolith);
    expect(ship()?.state).toBe('dispatched');
    state.tick++;
    hangarMissions(state);
    expect(state.resources.regolith).toBe(regolith + finds.types[kind].rg);
    expect(tile).toMatchObject({ eventType: null, isDeepScanned: false, findAmount: null });
    expect(ship()).toMatchObject({ state: 'docked', statusPoints: 20 - config.ships.freighter.wear_per_sol });
  });

  it('a ship that would not come home stays', () => {
    const { fly, ship } = withShip('find_small', config.ships.freighter.id);
    const s = ship();
    if (s) s.statusPoints = config.ships.freighter.wear_per_sol;
    expect(refusal(fly)).toBe('ship_too_worn');
  });

  it('offers exactly one way per find: the freighter for all of it, then the drone, then by hand', () => {
    const { state, tile, ship } = withShip('find_medium', drone);
    const { rg, load, ap } = finds.types.find_medium;
    const offer = () => findAction(state, tile, 'find_medium');
    expect(offer()).toMatchObject({ action: 'flight', ship_key: 'drone', yield: { total: load } });
    state.ships.push({ ...(ship() as GameState['ships'][number]), id: 99, bay: 1, shipId: config.ships.freighter.id });
    expect(offer()).toMatchObject({ action: 'flight', ship_key: 'freighter', yield: { total: rg } });
    // The last load is home sooner with the drone.
    tile.findAmount = load;
    expect(offer()).toMatchObject({ ship_key: 'drone' });
    // Without provisions every way is shut, so the offer stays and the button names what is missing.
    state.resources.organics = 0;
    expect(offer()).toMatchObject({ ship_key: 'drone', costs: { organika: finds.organika } });
    const costs = { ap_cost: ap, organika: finds.organika };
    const byHand = { action: 'self_salvage', reason: 'self_no_ship', costs, yield: { total: load } };
    for (const s of state.ships) s.statusPoints = 0.5;
    expect(offer()).toMatchObject(byHand);
    state.buildings = state.buildings.filter((b) => b.buildingId !== HANGAR);
    expect(offer()).toMatchObject({ action: 'self_salvage', reason: 'self' });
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
