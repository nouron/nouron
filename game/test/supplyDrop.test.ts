// The Nexus drops three crates of compounds when phase 2 begins (owner 2026-12-30).
import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { deepScan, salvageFind } from '../src/rules/colonyActions.ts';
import { findAction } from '../src/api/colony.ts';
import { completeFindFlight, deliverSalvage } from '../src/rules/findFlight.ts';
import { newRun } from '../src/rules/newRun.ts';
import { advanceRun } from '../src/rules/run.ts';
import type { GameState } from '../src/state.ts';

const { supply_drop: drop, types } = config.game.finds;
const crates = (state: GameState) => state.tiles.filter((t) => t.eventType === 'find_crate');

/** A run that enters phase 2 with this Sol change. */
function phase2(seed = 5n): GameState {
  const state = newRun(seed);
  const [first] = state.buildings;
  if (!first) throw new Error('no start buildings');
  for (const [id, level] of [
    [25, 2],
    [41, 1],
    [54, 1],
    [52, 1],
  ] as const) {
    const row = state.buildings.find((b) => b.buildingId === id);
    if (row) row.level = level;
    else state.buildings.push({ ...first, buildingId: id, level, tileX: null, tileY: null });
  }
  state.advisors = [35, 92].map((personellId) => ({ personellId, rank: 1, activeTicks: 0, lockedUntilTick: null }));
  state.tick = 9;
  advanceRun(state);
  expect(state.run.phase).toBe(2);
  return state;
}

describe('the supply drop', () => {
  it('comes once, with phase 2, and the Nexus says so', () => {
    expect(crates(newRun(5n))).toEqual([]);
    const state = phase2();
    expect(crates(state)).toHaveLength(drop.crates);
    advanceRun(state);
    expect(crates(state)).toHaveLength(drop.crates);
    expect(state.events.filter((e) => e.event === 'run.nexus_supply_drop')).toHaveLength(1);
  });

  it('misses the colony: the crates send a signal from free ground outside, never on top of anything', () => {
    const spots = new Set<string>();
    for (let seed = 1n; seed <= 40n; seed++) {
      const before = newRun(seed);
      const state = phase2(seed);
      const found = crates(state);
      expect(found).toHaveLength(drop.crates);
      for (const t of found) {
        spots.add(`${String(t.q)},${String(t.r)}`);
        expect(t).toMatchObject({
          isColonyZone: false,
          tileType: 'terrain_empty',
          isExplored: true,
          isDeepScanned: false,
        });
        expect(state.buildings.some((b) => b.tileX === t.q && b.tileY === t.r)).toBe(false);
        expect(before.tiles.find((x) => x.q === t.q && x.r === t.r)?.eventType).toBeNull();
      }
    }
    expect(spots.size).toBeGreaterThan(10);
  });

  it('is scanned and brought in like a find, but holds compounds', () => {
    const state = phase2();
    const [tile, second] = crates(state);
    if (!tile || !second) throw new Error('no crates');
    state.resources.organics = 10;
    state.apUsed = { tick: state.tick, amount: 0 };
    deepScan(state, tile.q, tile.r);
    expect(findAction(state, tile, 'find_crate')).toMatchObject({ action: 'self_salvage', yield: { total: 5 } });
    const { regolith, compounds } = state.resources;
    salvageFind(state, tile.q, tile.r);
    expect(tile.eventType).toBeNull();
    deliverSalvage(state);
    expect(state.resources).toMatchObject({ regolith, compounds: compounds + types.find_crate.compounds });
    expect(state.events.at(-1)).toMatchObject({ event: 'colony.tile_salvaged', params: { rg: 0, compounds: 5 } });

    second.isDeepScanned = true;
    expect(completeFindFlight(state, second, config.ships.drone.id)).toEqual({ compounds: 5 });
    expect(state.resources).toMatchObject({ regolith, compounds: compounds + 10 });
  });
});
