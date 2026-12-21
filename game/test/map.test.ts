import { describe, expect, it } from 'vitest';
import { assignFinds, outerRingTiles, resourceMaxFor } from '../src/rules/map.ts';
import golden from './golden/maps.json' with { type: 'json' };

describe('map generation parity with PHP', () => {
  it.each(golden)('seed $seed', ({ seed, tiles }) => {
    const actual = assignFinds(outerRingTiles(BigInt(seed)), BigInt(seed));
    expect(actual).toEqual(
      tiles.map((t) => ({
        q: t.q,
        r: t.r,
        ring: t.ring,
        tileType: t.tile_type,
        eventType: t.event_type,
        isColonyZone: false,
        isScenery: false,
        isExplored: t.is_explored === 1,
        isDeepScanned: false,
        resourceAmount: t.resource_amount,
        resourceMax: t.resource_max,
      })),
    );
  });

  it('throws on a regolith tile without configured deposit', () => {
    expect(() => resourceMaxFor('regolith_y9_d9')).toThrow('regolith_y9_d9');
  });
});
