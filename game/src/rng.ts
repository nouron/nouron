// Port of app/Support/SeededRandom.php: PHP's Randomizer over Xoshiro256StarStar, so that a seed
// plays out exactly like in the PHP game. Verified against test/golden/rng.json.

const u64 = (x: bigint): bigint => BigInt.asUintN(64, x);
const rotl = (x: bigint, k: bigint): bigint => u64((x << k) | (x >> (64n - k)));
const UINT32_MAX = 0xffffffff;
/** app/Support/RunSeed.php MODULUS */
const SEED_MODULUS = 0x7fffffffffffn;

export interface Rng {
  getInt(min: number, max: number): number;
}

export function generator(seed: bigint): Rng {
  // SplitMix64 expands the seed into the 256 bit state.
  let x = u64(seed);
  const splitmix = (): bigint => {
    x = u64(x + 0x9e3779b97f4a7c15n);
    let r = x;
    r = u64((r ^ (r >> 30n)) * 0xbf58476d1ce4e5b9n);
    r = u64((r ^ (r >> 27n)) * 0x94d049bb133111ebn);
    return r ^ (r >> 31n);
  };
  let s0 = splitmix();
  let s1 = splitmix();
  let s2 = splitmix();
  let s3 = splitmix();

  const next32 = (): number => {
    const result = u64(rotl(u64(s1 * 5n), 7n) * 9n);
    const t = u64(s1 << 17n);
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= t;
    s3 = rotl(s3, 45n);
    return Number(result & 0xffffffffn);
  };

  return {
    getInt(min, max) {
      let umax = max - min;
      if (umax < 0 || umax > UINT32_MAX) throw new RangeError(`unsupported range ${min}..${max}`);
      let result = next32();
      if (umax === UINT32_MAX) return min + result;
      umax += 1;
      if (Number.isInteger(Math.log2(umax))) return min + (result % umax);
      // Rejection sampling, as in php_random_range32.
      const limit = UINT32_MAX - (UINT32_MAX % umax) - 1;
      while (result > limit) result = next32();
      return min + (result % umax);
    },
  };
}

export function seededInt(seed: bigint, min: number, max: number): number {
  return max <= min ? min : generator(seed).getInt(min, max);
}

export function reduceSeed(seed: bigint): bigint {
  return seed % SEED_MODULUS;
}

/** IEEE crc32 of the UTF-8 bytes, like PHP's crc32(). */
export function crc32(text: string): number {
  let crc = UINT32_MAX;
  for (const byte of utf8(text)) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ UINT32_MAX) >>> 0;
}

// TextEncoder is not part of the ES lib the core compiles against.
function utf8(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const c = char.codePointAt(0) ?? 0;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return bytes;
}
