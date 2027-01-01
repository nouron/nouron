import { describe, expect, it } from 'vitest';
import { buildingById, config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { advisorId } from '../src/rules/ap.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const ok = (state: GameState, action: Action) => {
  const result = act(state, action);
  if (!result.ok) throw new Error(`refused: ${result.error}`);
  return result;
};
const error = (state: GameState, action: Action): string => {
  const result = act(state, action);
  return result.ok ? 'no error' : result.error;
};

const fresh = () => newRun(7n);
const hexes = (a: { q: number; r: number }, b: { q: number; r: number }) =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
const emptyZoneTile = (state: GameState) => {
  const tile = state.tiles.find(
    (t) =>
      t.isColonyZone && !(t.q === 0 && t.r === 0) && !state.buildings.some((b) => b.tileX === t.q && b.tileY === t.r),
  );
  if (!tile) throw new Error('no free tile in the colony zone');
  return tile;
};
const regolithTile = (state: GameState) => {
  const tile = state.tiles.find(
    (t) =>
      t.tileType.startsWith('regolith_') &&
      t.eventType === null &&
      !state.buildings.some((b) => b.tileX === t.q && b.tileY === t.r),
  );
  if (!tile) throw new Error('no regolith tile');
  tile.isExplored = false;
  return tile;
};
const ringTwo = (state: GameState) => {
  const tile = state.tiles.find((t) => t.ring === 2 && !t.isExplored && !t.isScenery && t.eventType === null);
  if (!tile) throw new Error('no ring-2 tile');
  return tile;
};

describe('every action runs on a copy', () => {
  it('a refused action leaves the state as it was and records nothing', () => {
    const state = fresh();
    const before = structuredClone(state);
    expect(error(state, { type: 'explore', q: 99, r: 99 })).toBe('tile_not_found');
    expect(state).toEqual(before);
  });

  it('an accepted action records itself and does not touch the old state', () => {
    const state = fresh();
    const before = structuredClone(state);
    const tile = ringTwo(state);
    const result = ok(state, { type: 'explore', q: tile.q, r: tile.r });
    expect(state).toEqual(before);
    expect(result.state.actions.at(-1)).toEqual({
      tick: state.tick,
      action: { type: 'explore', q: tile.q, r: tile.r },
    });
  });

  it('nothing runs once the run is over', () => {
    const state = fresh();
    state.run.status = 'failed';
    expect(error(state, { type: 'endSol' })).toBe('run_not_started');
  });
});

describe('explore', () => {
  it('opens a tile for its ring price and refuses a second look', () => {
    const state = fresh();
    const tile = ringTwo(state);
    const { state: after } = ok(state, { type: 'explore', q: tile.q, r: tile.r });
    expect(after.tiles.find((t) => t.q === tile.q && t.r === tile.r)?.isExplored).toBe(true);
    expect(after.apUsed.amount).toBe(config.game.colony.explore_cost_per_ring[2]);
    expect(after.events.at(-1)?.event).toBe('colony.tile_explored');
    expect(error(after, { type: 'explore', q: tile.q, r: tile.r })).toBe('already_explored');
  });

  it('needs the AP, and the navigation voucher of Lenn makes it free once', () => {
    const state = fresh();
    const tile = ringTwo(state);
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(error(state, { type: 'explore', q: tile.q, r: tile.r })).toBe('no_nav_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    state.cantina.navVoucherActive = true;
    const { state: after } = ok(state, { type: 'explore', q: tile.q, r: tile.r });
    expect(after.apUsed.amount).toBe(0);
    expect(after.cantina.navVoucherActive).toBe(false);
  });
});

describe('place', () => {
  it('puts a new building on a free tile of the colony zone as a site', () => {
    const state = fresh();
    build(state, 25, 2);
    state.resources.regolith = 500;
    state.resources.compounds = 200;
    const tile = emptyZoneTile(state);
    const { state: after } = ok(state, { type: 'place', buildingId: 41, q: tile.q, r: tile.r });
    const placed = after.buildings.find((b) => b.buildingId === 41);
    expect(placed).toMatchObject({ level: 0, tileX: tile.q, tileY: tile.r, apSpent: 1 });
    expect(after.apUsed.amount).toBe(1);
    expect(after.events.at(-1)?.event).toBe('colony.building_placed');
  });

  it('refuses the centre, a second building on a tile, outside the zone and without Regolith', () => {
    const state = fresh();
    build(state, 25, 2);
    state.resources.regolith = 500;
    const tile = emptyZoneTile(state);
    expect(error(state, { type: 'place', buildingId: 41, q: 0, r: 0 })).toBe('tile_occupied');
    const taken = state.buildings.find((b) => b.tileX !== null);
    expect(error(state, { type: 'place', buildingId: 41, q: taken?.tileX ?? 0, r: taken?.tileY ?? 0 })).toBe(
      'tile_occupied',
    );
    const outside = ringTwo(state);
    expect(error(state, { type: 'place', buildingId: 41, q: outside.q, r: outside.r })).toBe('tile_outside_colony');
    expect(error(state, { type: 'place', buildingId: 9999, q: tile.q, r: tile.r })).toBe('building_not_found');
    state.resources.regolith = 0;
    expect(error(state, { type: 'place', buildingId: 41, q: tile.q, r: tile.r })).toBe('resource_limit');
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(error(state, { type: 'place', buildingId: 41, q: tile.q, r: tile.r })).toBe('ap_limit');
  });

  it('refuses a hazard zone and a tile nobody has explored, for free', () => {
    const state = fresh();
    build(state, 25, 2);
    state.resources.regolith = 500;
    state.resources.compounds = 200;
    const tile = emptyZoneTile(state);
    const action = { type: 'place', buildingId: 41, q: tile.q, r: tile.r } as const;
    tile.tileType = 'terrain_hazard';
    expect(error(state, action)).toBe('tile_not_buildable');
    // Under fog the refusal must not tell what lies there.
    tile.isExplored = false;
    expect(error(state, action)).toBe('not_explored');
    Object.assign(tile, { tileType: 'terrain_empty', eventType: 'find_small' });
    expect(error(state, action)).toBe('not_explored');
    Object.assign(tile, { eventType: null, isExplored: true });
    ok(state, action);
  });

  it('a path building needs the agrardome first', () => {
    const state = fresh();
    build(state, 25, 3);
    const tile = emptyZoneTile(state);
    expect(error(state, { type: 'place', buildingId: SCIENCELAB, q: tile.q, r: tile.r })).toBe('agrardom_required');
  });

  it('the harvester only goes onto explored regolith and can be moved at a price of AP per hex', () => {
    const state = fresh();
    const tile = regolithTile(state);
    expect(error(state, { type: 'place', buildingId: HARVESTER, q: tile.q, r: tile.r })).toBe('not_explored');
    tile.isExplored = true;
    const flat = emptyZoneTile(state);
    expect(error(state, { type: 'place', buildingId: HARVESTER, q: flat.q, r: flat.r })).toBe(
      'harvester_needs_regolith',
    );
    const { state: placed } = ok(state, { type: 'place', buildingId: HARVESTER, q: tile.q, r: tile.r });
    expect(placed.buildings.filter((b) => b.buildingId === HARVESTER)).toHaveLength(1);
    // Move to a second regolith tile: the harvester stays one building and is in transit.
    const second = placed.tiles.find(
      (t) =>
        hexes(t, tile) === 2 &&
        t.eventType === null &&
        !placed.buildings.some((b) => b.tileX === t.q && b.tileY === t.r),
    );
    if (!second) throw new Error('no second regolith tile');
    second.isExplored = true;
    second.tileType = tile.tileType;
    placed.tick += 1;
    const { state: moved } = ok(placed, { type: 'place', buildingId: HARVESTER, q: second.q, r: second.r });
    const harvester = moved.buildings.find((b) => b.buildingId === HARVESTER);
    expect(harvester).toMatchObject({ tileX: second.q, tileY: second.r, pendingUntilTick: moved.tick });
    // two hexes at one AP each
    expect(moved.apUsed).toEqual({ tick: moved.tick, amount: 2 });
    expect(error(moved, { type: 'place', buildingId: HARVESTER, q: tile.q, r: tile.r })).toBe('harvester_in_transit');
  });
});

describe('invest and repair', () => {
  const cc = (state: GameState) => state.buildings.find((b) => b.buildingId === COMMAND_CENTER);

  it('puts one AP into a level and stops at the daily cap of the building', () => {
    const state = fresh();
    build(state, COMMAND_CENTER, 3);
    const result = ok(state, { type: 'invest', buildingId: HOUSING, instanceId: 1, ap: 2 });
    expect(result.info).toEqual({ applied: 1, stoppedBy: 'building_ap_cap', leveledUp: false });
    expect(result.state.buildings.find((b) => b.buildingId === HOUSING)?.apSpent).toBe(1);
    expect(result.state.apUsed.amount).toBe(1);
    expect(error(result.state, { type: 'invest', buildingId: HOUSING, instanceId: 1, ap: 1 })).toBe('building_ap_cap');
  });

  it('refuses an invalid amount, an unknown building and a command center level without agrardome', () => {
    const state = fresh();
    expect(error(state, { type: 'invest', buildingId: HOUSING, instanceId: 1, ap: 0 })).toBe('invalid_ap');
    expect(error(state, { type: 'invest', buildingId: HOUSING, instanceId: 1, ap: 21 })).toBe('invalid_ap');
    expect(error(state, { type: 'invest', buildingId: HOUSING, instanceId: 9, ap: 1 })).toBe('building_not_found');
    expect(cc(state)?.level).toBe(1);
    expect(error(state, { type: 'invest', buildingId: COMMAND_CENTER, instanceId: 1, ap: 1 })).toBe(
      'agrardom_required',
    );
  });

  it('a command center level opens its new tiles of the colony zone', () => {
    const state = fresh();
    const dome = emptyZoneTile(state);
    build(state, 41, 1);
    Object.assign(state.buildings.find((b) => b.buildingId === 41) ?? {}, { tileX: dome.q, tileY: dome.r });
    state.resources.regolith = 1000;
    state.resources.compounds = 1000;
    const row = cc(state);
    const before = state.tiles.filter((t) => t.isColonyZone).length;
    let after = state;
    for (let sol = 0; sol < 40 && cc(after)?.level === row?.level; sol++) {
      after = structuredClone(after);
      after.tick += 1;
      after.apUsed = { tick: after.tick, amount: 0 };
      after = ok(after, { type: 'invest', buildingId: COMMAND_CENTER, instanceId: 1, ap: 1 }).state;
    }
    expect(cc(after)?.level).toBe((row?.level ?? 0) + 1);
    const zone = after.tiles.filter((t) => t.isColonyZone);
    expect(zone).toHaveLength(before + 3);
    expect(zone.every((t) => t.isExplored)).toBe(true);
    // Outside the zone nothing opens by itself.
    expect(after.tiles.filter((t) => t.isExplored && !t.isColonyZone)).toHaveLength(
      state.tiles.filter((t) => t.isExplored && !zone.some((z) => z.q === t.q && z.r === t.r)).length,
    );
  });

  it('repairs a worn building for Regolith and AP, and refuses a full or unfinished one', () => {
    const state = fresh();
    const house = state.buildings.find((b) => b.buildingId === HOUSING);
    if (!house) throw new Error('no housing');
    house.statusPoints = buildingById(HOUSING).maxStatusPoints;
    expect(error(state, { type: 'repair', buildingId: HOUSING, instanceId: 1 })).toBe('repair_full');
    house.statusPoints = 5;
    const { state: after } = ok(state, { type: 'repair', buildingId: HOUSING, instanceId: 1 });
    expect(after.buildings.find((b) => b.buildingId === HOUSING)?.statusPoints).toBeGreaterThan(5);
    expect(after.apUsed.amount).toBe(1);
    state.resources.regolith = 0;
    expect(error(state, { type: 'repair', buildingId: HOUSING, instanceId: 1 })).toBe('repair_no_regolith');
    house.level = 0;
    expect(error(state, { type: 'repair', buildingId: HOUSING, instanceId: 1 })).toBe('repair_under_construction');
    expect(error(state, { type: 'repair', buildingId: HOUSING, instanceId: 8 })).toBe('building_not_found');
  });
});

describe('advisors', () => {
  const engineer = config.advisors.engineer.id;

  it('hires within the slots and charges the wages; refuses duplicates, full slots and unknown ids', () => {
    const state = fresh();
    state.resources.credits = 5000;
    const { state: hired } = ok(state, { type: 'hire', personellId: engineer });
    expect(hired.advisors.map((a) => a.personellId)).toContain(advisorId('engineer'));
    expect(hired.resources.credits).toBe(5000 - config.advisors.engineer.credits);
    expect(error(hired, { type: 'hire', personellId: engineer })).toBe('duplicate');
    expect(error(hired, { type: 'hire', personellId: 123456 })).toBe('unknown_advisor');
    expect(error(hired, { type: 'hire', personellId: config.advisors.scientist.id })).toBe('slot_full');
    state.resources.credits = 0;
    expect(error(state, { type: 'hire', personellId: engineer })).toBe('insufficient_credits');
  });

  it('a path advisor needs his building', () => {
    const state = fresh();
    state.resources.credits = 5000;
    build(state, 25, 3);
    expect(error(state, { type: 'hire', personellId: config.advisors.pilot.id })).toBe('path_building_missing');
    build(state, HANGAR, 1);
    const hangar = state.buildings.find((b) => b.buildingId === HANGAR);
    if (hangar) hangar.tileX = 1;
    expect(error(state, { type: 'hire', personellId: config.advisors.pilot.id })).toBe('no error');
  });

  it('a dismissed advisor cannot be hired again in the same Sol', () => {
    const state = fresh();
    state.resources.credits = 5000;
    hire(state, engineer, 1);
    const { state: fired } = ok(state, { type: 'fire', personellId: engineer });
    expect(fired.advisors).toEqual([]);
    expect(error(fired, { type: 'hire', personellId: engineer })).toBe('dismissed_this_tick');
    expect(error(fired, { type: 'fire', personellId: engineer })).toBe('advisor_not_found');
    fired.tick += 1;
    expect(error(fired, { type: 'hire', personellId: engineer })).toBe('no error');
  });

  it('promotes after enough active Sols, for Credits, up to rank 3', () => {
    const state = fresh();
    state.resources.credits = 5000;
    hire(state, engineer, 1);
    const advisor = state.advisors[0];
    if (!advisor) throw new Error('no advisor');
    expect(error(state, { type: 'promote', personellId: 9 })).toBe('not_found');
    expect(error(state, { type: 'promote', personellId: engineer })).toBe('not_eligible');
    advisor.activeTicks = config.game.advisor.rank_thresholds[1];
    const { state: promoted } = ok(state, { type: 'promote', personellId: engineer });
    expect(promoted.advisors[0]?.rank).toBe(2);
    expect(promoted.resources.credits).toBe(5000 - config.game.advisor.promotion_costs[2]);
    state.resources.credits = 0;
    expect(error(state, { type: 'promote', personellId: engineer })).toBe('insufficient_credits');
    advisor.rank = 3;
    expect(error(state, { type: 'promote', personellId: engineer })).toBe('max_rank');
  });
});

describe('research and end of Sol', () => {
  it('refuses an unknown order and an invalid AP amount', () => {
    const state = fresh();
    const id = config.knowledge.cartography.id;
    expect(error(state, { type: 'research', id, order: 'sideways' as 'add', ap: 1 })).toBe('unknown_order');
    expect(error(state, { type: 'research', id, order: 'add', ap: 0 })).toBe('invalid_ap');
  });

  it('endSol moves the Sol on and writes a run event', () => {
    const state = fresh();
    const { state: after } = ok(state, { type: 'endSol' });
    expect(after.tick).toBe(state.tick + 1);
    expect(after.events.at(-1)).toMatchObject({ event: 'run.sol_advanced', area: 'run' });
  });

  it('the bar opens a first conversation partner when it is first leveled', () => {
    const state = fresh();
    build(state, COMMAND_CENTER, 5);
    build(state, BAR, 0);
    const bar = state.buildings.find((b) => b.buildingId === BAR);
    if (!bar) throw new Error('no bar');
    Object.assign(bar, { tileX: 1, tileY: -1, apSpent: 4 });
    const result = ok(state, { type: 'invest', buildingId: BAR, instanceId: 1, ap: 1 });
    expect(result.info).toEqual({ applied: 1, leveledUp: true });
    expect(result.state.buildings.find((b) => b.buildingId === BAR)?.level).toBe(1);
    expect(result.state.cantina.codex['bartender']).toBe(1);
  });
});
