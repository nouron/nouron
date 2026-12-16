import { describe, expect, it } from 'vitest';
import { crc32, generator, reduceSeed, seededInt } from '../src/rng.ts';
import golden from './golden/rng.json' with { type: 'json' };

describe('rng parity with PHP', () => {
  it.each(golden.sequences)('seed $seed yields the same draws', ({ seed, draws, reduced }) => {
    const rng = generator(BigInt(seed));
    for (const [min, max, value] of draws as [number, number, number][]) {
      expect(rng.getInt(min, max), `range ${min}..${max}`).toBe(value);
    }
    expect(reduceSeed(BigInt(seed))).toBe(BigInt(reduced));
  });

  it('matches PHP crc32', () => {
    for (const [text, value] of golden.crc32 as [string, number][]) {
      expect(crc32(text)).toBe(value);
    }
  });

  it('returns min for an empty range', () => {
    expect(seededInt(1n, 5, 2)).toBe(5);
  });

  it('rejects ranges wider than 32 bit instead of drawing a biased value', () => {
    expect(() => generator(1n).getInt(0, 2 ** 40)).toThrow(RangeError);
  });
});
