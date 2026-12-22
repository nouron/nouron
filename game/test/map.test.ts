import { describe, expect, it } from 'vitest';
import { assignFinds, outerRingTiles, resourceMaxFor } from '../src/rules/map.ts';

describe('map generation', () => {
  const tiles = (seed: bigint) => assignFinds(outerRingTiles(seed), seed);

  it('is the same for the same seed and differs between seeds', () => {
    expect(tiles(7n)).toEqual(tiles(7n));
    expect(tiles(7n)).not.toEqual(tiles(8n));
  });

  it('lays out the outer rings without double tiles', () => {
    const list = tiles(7n);
    expect(list.length).toBeGreaterThan(0);
    expect(new Set(list.map((t) => `${t.q},${t.r}`)).size).toBe(list.length);
    expect(list.every((t) => t.ring >= 2 && !t.isColonyZone && !t.isDeepScanned)).toBe(true);
  });

  it('gives every regolith tile a deposit within its maximum', () => {
    for (const t of tiles(42n).filter((x) => x.tileType.startsWith('regolith'))) {
      expect(t.resourceMax).toBe(resourceMaxFor(t.tileType));
      expect(t.resourceAmount).toBeGreaterThan(0);
      expect(t.resourceAmount).toBeLessThanOrEqual(t.resourceMax ?? 0);
    }
  });

  it('hides finds on tiles that are not yet explored', () => {
    const list = tiles(7n);
    expect(list.some((t) => t.eventType !== null)).toBe(true);
    expect(list.filter((t) => t.eventType !== null).every((t) => !t.isDeepScanned)).toBe(true);
  });

  it('throws on a regolith tile without configured deposit', () => {
    expect(() => resourceMaxFor('regolith_y9_d9')).toThrow('regolith_y9_d9');
  });
});
