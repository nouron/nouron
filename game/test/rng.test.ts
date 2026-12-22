import { describe, expect, it } from 'vitest';
import { crc32, generator, reduceSeed, seededInt } from '../src/rng.ts';

// Saved runs depend on these exact draws: a change here changes every map and every encounter of a seed.
describe('rng', () => {
  it('seed 0 yields the fixed first draws', () => {
    const rng = generator(0n);
    const draws: [number, number, number][] = [
      [0, 99, 92],
      [0, 8, 3],
      [0, 1, 0],
      [0, 7, 4],
      [5, 5, 5],
      [-3, 3, 0],
      [0, 255, 152],
      [0, 3000000000, 2411924031],
      [0, 4294967295, 2807273265],
    ];
    for (const [min, max, value] of draws) expect(rng.getInt(min, max), `range ${min}..${max}`).toBe(value);
  });

  it('is repeatable for a seed and differs between seeds', () => {
    const run = (seed: bigint) =>
      Array.from(
        { length: 5 },
        (
          (g) => () =>
            g.getInt(0, 1000)
        )(generator(seed)),
      );
    expect(run(42n)).toEqual(run(42n));
    expect(run(42n)).not.toEqual(run(43n));
  });

  it('keeps small seeds and folds big ones', () => {
    for (const seed of [0n, 1n, 42n, 123456789n]) expect(reduceSeed(seed)).toBe(seed);
    expect(reduceSeed(9223372036854775807n)).toBeLessThan(2n ** 63n);
  });

  it('computes the standard CRC-32', () => {
    expect(crc32('')).toBe(0);
    expect(crc32('a')).toBe(3904355907);
    expect(crc32('Kolonie äöü')).toBe(3848634516);
  });

  it('returns min for an empty range', () => {
    expect(seededInt(1n, 5, 2)).toBe(5);
  });

  it('rejects ranges wider than 32 bit instead of drawing a biased value', () => {
    expect(() => generator(1n).getInt(0, 2 ** 40)).toThrow(RangeError);
  });
});
