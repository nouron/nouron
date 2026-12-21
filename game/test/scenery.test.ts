import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { act } from '../src/rules/actions.ts';
import { BIO_FACILITY, HARVESTER } from '../src/rules/ids.ts';
import { assignFinds, colonyZone, mapTiles, outerRingTiles, ringCoords, sceneryTiles } from '../src/rules/map.ts';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave } from '../src/state.ts';

const seeds = Array.from({ length: 40 }, (_, i) => BigInt(i + 1));
const x = (t: { q: number; r: number }) => t.q + t.r / 2;

describe('scenery tiles of the wider map', () => {
  it('are flagged, lie on rings 3 and 4 and never collide with the old outer ring', () => {
    for (const seed of seeds) {
      const outer = new Set(outerRingTiles(seed).map((t) => `${t.q},${t.r}`));
      for (const t of sceneryTiles(seed, outerRingTiles(seed))) {
        expect(t.isScenery).toBe(true);
        expect([3, 4]).toContain(t.ring);
        expect(outer.has(`${t.q},${t.r}`)).toBe(false);
        expect(t.isColonyZone).toBe(false);
      }
    }
  });

  it('fill the wings of ring 3 completely and the arcs of ring 4 apart from rare gaps', () => {
    const { ring3_min_x: min3, ring4_min_x: min4 } = config.game.colony.scenery;
    const wing = (ring: number, min: number) => ringCoords(ring).filter(([q, r]) => Math.abs(q + r / 2) >= min);
    let ring4 = 0;
    for (const seed of seeds) {
      const outer = outerRingTiles(seed);
      const all = [...outer, ...sceneryTiles(seed, outer)];
      const have = new Set(all.map((t) => `${t.q},${t.r}`));
      for (const [q, r] of wing(3, min3)) expect(have.has(`${q},${r}`)).toBe(true);
      const arc = all.filter((t) => t.ring === 4);
      expect(arc.every((t) => Math.abs(x(t)) >= min4)).toBe(true);
      ring4 += arc.length;
    }
    const full = wing(4, min4).length * seeds.length;
    expect(ring4).toBeLessThan(full); // gaps exist ...
    expect(ring4).toBeGreaterThan(full * 0.8); // ... but are rare
  });

  it('have the ring-3 mix without regolith, and are deterministic', () => {
    for (const seed of seeds) {
      const outer = outerRingTiles(seed);
      const first = sceneryTiles(seed, outer);
      expect(sceneryTiles(seed, outer)).toEqual(first);
      expect(first.some((t) => t.tileType.startsWith('regolith_'))).toBe(false);
      expect(first.every((t) => t.resourceMax === null)).toBe(true);
    }
  });

  it('leave the old map and its finds as they were', () => {
    for (const seed of seeds) {
      const old = assignFinds(outerRingTiles(seed), seed);
      const all = mapTiles(seed);
      expect(all.filter((t) => !t.isScenery)).toEqual(old);
    }
  });

  it('carry the extra finds, only on empty scenery ground', () => {
    const pool = Object.values(config.game.finds.scenery_pool).reduce((a, b) => a + b, 0);
    for (const seed of seeds) {
      const found = mapTiles(seed).filter((t) => t.isScenery && t.eventType !== null);
      expect(found).toHaveLength(pool);
      expect(found.every((t) => t.tileType === 'terrain_empty')).toBe(true);
    }
  });

  it('never join the colony zone', () => {
    const seed = 7n;
    const without = mapTiles(seed).filter((t) => !t.isScenery);
    for (let level = 0; level <= 5; level++) {
      expect(colonyZone(mapTiles(seed), level)).toEqual(colonyZone(without, level));
    }
  });

  it('refuse every building, the harvester included', () => {
    const state = newRun(7n);
    const tile = state.tiles.find((t) => t.isScenery && t.tileType === 'terrain_empty' && t.eventType === null);
    if (!tile) throw new Error('no scenery tile');
    tile.isExplored = true;
    tile.isColonyZone = true; // even a broken zone flag must not open it
    const placed = act(state, { type: 'place', buildingId: BIO_FACILITY, q: tile.q, r: tile.r });
    expect(placed).toMatchObject({ ok: false, error: 'tile_not_buildable' });
    tile.tileType = 'regolith_y1_d1';
    const harvester = act(state, { type: 'place', buildingId: HARVESTER, q: tile.q, r: tile.r });
    expect(harvester).toMatchObject({ ok: false, error: 'tile_not_buildable' });
  });

  it('cost as much to explore as ring 3', () => {
    const state = newRun(7n);
    const tile = state.tiles.find((t) => t.ring === 4);
    if (!tile) throw new Error('no ring-4 tile');
    const cost = config.game.colony.explore_cost_per_ring[3];
    const done = act(state, { type: 'explore', q: tile.q, r: tile.r });
    expect(done.ok).toBe(true);
    if (done.ok) expect(done.state.tiles.find((t) => t.q === tile.q && t.r === tile.r)?.isExplored).toBe(true);
    expect(config.game.colony.explore_cost_per_ring[4]).toBe(cost);
  });

  it('are optional in an older save', () => {
    const raw = JSON.parse(JSON.stringify(newRun(7n))) as { tiles: Record<string, unknown>[] };
    for (const t of raw.tiles) delete t['isScenery'];
    expect(parseSave(raw).tiles.some((t) => t.isScenery)).toBe(false);
  });
});
