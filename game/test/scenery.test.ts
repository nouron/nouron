import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { act } from '../src/rules/actions.ts';
import { apAvailable } from '../src/rules/ap.ts';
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

  it('have the ring-3 mix with regolith deposits, and are deterministic', () => {
    let regolith = 0;
    for (const seed of seeds) {
      const outer = outerRingTiles(seed);
      const first = sceneryTiles(seed, outer);
      expect(sceneryTiles(seed, outer)).toEqual(first);
      for (const t of first) {
        const isRegolith = t.tileType.startsWith('regolith_');
        regolith += isRegolith ? 1 : 0;
        expect(t.resourceMax !== null).toBe(isRegolith);
      }
    }
    expect(regolith).toBeGreaterThan(0);
  });

  it('leave the old map and its finds as they were', () => {
    for (const seed of seeds) {
      const old = assignFinds(outerRingTiles(seed), seed);
      const all = mapTiles(seed);
      expect(all.filter((t) => !t.isScenery)).toEqual(old);
    }
  });

  it('carry the extra finds, only on empty scenery ground and never more than the pool', () => {
    const pool = Object.values(config.game.finds.scenery_pool).reduce((a, b) => a + b, 0);
    let total = 0;
    for (const seed of seeds) {
      const found = mapTiles(seed).filter((t) => t.isScenery && t.eventType !== null);
      expect(found.length).toBeLessThanOrEqual(pool);
      expect(found.every((t) => t.tileType === 'terrain_empty')).toBe(true);
      total += found.length;
    }
    expect(total).toBeGreaterThan(pool * seeds.length * 0.8); // a seed with little empty ground gets fewer
  });

  it('never join the colony zone', () => {
    const seed = 7n;
    const without = mapTiles(seed).filter((t) => !t.isScenery);
    for (let level = 0; level <= 5; level++) {
      expect(colonyZone(mapTiles(seed), level)).toEqual(colonyZone(without, level));
    }
  });

  it('refuse every building but the harvester', () => {
    const state = newRun(7n);
    const tile = state.tiles.find((x) => x.isScenery && x.tileType === 'terrain_empty' && x.eventType === null);
    if (!tile) throw new Error('no scenery tile');
    tile.isExplored = true;
    tile.isColonyZone = true; // even a broken zone flag must not open it
    const placed = act(state, { type: 'place', buildingId: BIO_FACILITY, q: tile.q, r: tile.r });
    expect(placed).toMatchObject({ ok: false, error: 'tile_not_buildable' });
  });

  it('take the harvester on far regolith, which costs one AP per hex from where it stands', () => {
    const state = newRun(7n);
    const tile = state.tiles.find((x) => x.isScenery && x.ring === 4 && x.tileType.startsWith('regolith_'));
    if (!tile) throw new Error('no ring-4 regolith');
    tile.isExplored = true;
    state.tick = 3;
    const row = state.buildings.find((b) => b.buildingId === HARVESTER);
    if (!row?.tileX && row?.tileX !== 0) throw new Error('no harvester');
    const hexes =
      (Math.abs(tile.q - row.tileX) +
        Math.abs(tile.r - (row.tileY ?? 0)) +
        Math.abs(tile.q + tile.r - row.tileX - (row.tileY ?? 0))) /
      2;
    const cost = hexes * config.game.harvester.relocate_ap_per_hex;
    expect(cost).toBeGreaterThan(1);
    const before = apAvailable(state);
    const moved = act(state, { type: 'place', buildingId: HARVESTER, q: tile.q, r: tile.r });
    if (before < cost) {
      expect(moved).toMatchObject({ ok: false, error: 'ap_limit' });
    } else {
      expect(moved.ok).toBe(true);
      if (moved.ok) expect(apAvailable(moved.state)).toBe(before - cost);
    }
  });

  it('cost more to explore the farther they lie', () => {
    const state = newRun(7n);
    const tile = state.tiles.find((t) => t.ring === 4);
    if (!tile) throw new Error('no ring-4 tile');
    const done = act(state, { type: 'explore', q: tile.q, r: tile.r });
    expect(done.ok).toBe(true);
    if (done.ok) expect(done.state.tiles.find((t) => t.q === tile.q && t.r === tile.r)?.isExplored).toBe(true);
    const perRing = config.game.colony.explore_cost_per_ring;
    expect(perRing[4]).toBeGreaterThan(perRing[3]);
  });

  it('are optional in an older save', () => {
    const raw = JSON.parse(JSON.stringify(newRun(7n))) as { tiles: Record<string, unknown>[] };
    for (const t of raw.tiles) delete t['isScenery'];
    expect(parseSave(raw).tiles.some((t) => t.isScenery)).toBe(false);
  });
});
