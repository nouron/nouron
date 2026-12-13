// Port of ColonyTileService::randomizeOuterRingRows / computeColonyZoneCoords and FindPoolService::assign.
// The order of rng draws is part of the behaviour: do not reorder.
import { config } from '../data.ts';
import { generator, type Rng } from '../rng.ts';
import type { Tile } from '../state.ts';

const RING3_FRONTIER_COUNT = 9;
const FIND_SALT = 0x46494e44n;
/** Largest first: the large find gets the ring-3 preference. */
const FIND_ORDER = ['find_large', 'find_medium', 'find_small', 'find_false'] as const;

// y3_d3 (highest yield and deposit) is deliberately missing.
const COMBOS = ['y1_d1', 'y1_d2', 'y1_d3', 'y2_d1', 'y2_d2', 'y2_d3', 'y3_d1', 'y3_d2'].map((c) => `regolith_${c}`);

type Coord = [q: number, r: number];

/** Array access that fails loudly instead of yielding undefined. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- T ties the result to the list
function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new RangeError(`index ${index} out of bounds`);
  return value;
}

function swap<T>(list: T[], i: number, j: number): void {
  [list[i], list[j]] = [at(list, j), at(list, i)];
}

export function ringCoords(ring: number): Coord[] {
  if (ring === 0) return [[0, 0]];
  const dirs: Coord[] = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ];
  const coords: Coord[] = [];
  let q = ring;
  let r = 0;
  for (let side = 0; side < 6; side++) {
    const [dq, dr] = at(dirs, (side + 2) % 6);
    for (let step = 0; step < ring; step++) {
      coords.push([q, r]);
      q += dq;
      r += dr;
    }
  }
  return coords;
}

export function resourceMaxFor(tileType: string): number | null {
  if (!tileType.startsWith('regolith_')) return null;
  const max = (config.game.harvester.resource_max as Partial<Record<string, number>>)[tileType];
  if (max === undefined) throw new Error(`no resource_max for ${tileType}`);
  return max;
}

function tileTypeFor(ring: number, roll: number, comboRoll: number): string {
  if (ring <= 1) return 'terrain_empty';
  if (ring === 2) return roll < 10 ? 'terrain_hazard' : 'terrain_empty';
  if (roll < 5) return 'terrain_impassable';
  if (roll < 15) return 'terrain_hazard';
  if (roll < 65) return at(COMBOS, Math.trunc((comboRoll * COMBOS.length) / 100));
  return 'terrain_empty';
}

function tiers(combo: string): [yieldTier: number, depositTier: number] {
  const match = /^regolith_y(\d)_d(\d)$/.exec(combo);
  return [Number(match?.[1]), Number(match?.[2])];
}

/** True if neither combo dominates the other on both yield and deposit. */
function isContrastPair(a: string, b: string): boolean {
  const [yieldA, depositA] = tiers(a);
  const [yieldB, depositB] = tiers(b);
  const yieldCmp = Math.sign(yieldA - yieldB);
  const depositCmp = Math.sign(depositA - depositB);
  return yieldCmp !== 0 && depositCmp !== 0 && yieldCmp !== depositCmp;
}

function pickContrastPair(rng: Rng): [string, string] {
  for (;;) {
    const i = rng.getInt(0, COMBOS.length - 1);
    const j = rng.getInt(0, COMBOS.length - 1);
    if (i !== j && isContrastPair(at(COMBOS, i), at(COMBOS, j))) return [at(COMBOS, i), at(COMBOS, j)];
  }
}

function tile(q: number, r: number, ring: number, tileType: string, isExplored = false): Tile {
  const resourceMax = resourceMaxFor(tileType);
  return {
    q,
    r,
    ring,
    tileType,
    eventType: null,
    isColonyZone: false,
    isExplored,
    isDeepScanned: false,
    resourceAmount: resourceMax,
    resourceMax,
  };
}

/** Ring 2 (12 tiles) and 9 frontier tiles of ring 3, two of them explored regolith. */
export function outerRingTiles(seed: bigint): Tile[] {
  const rng = generator(seed);
  const roll = () => [rng.getInt(0, 99), rng.getInt(0, 99)] as const;

  const inner = ringCoords(2).map(([q, r]) => tile(q, r, 2, tileTypeFor(2, ...roll())));

  const coords = ringCoords(3);
  for (let i = coords.length - 1; i > 0; i--) swap(coords, i, rng.getInt(0, i));
  const frontier = coords
    .slice(0, RING3_FRONTIER_COUNT)
    .map(([q, r]) => ({ q, r, tileType: tileTypeFor(3, ...roll()), explored: false }));

  const first = rng.getInt(0, frontier.length - 1);
  let second = rng.getInt(0, frontier.length - 2);
  if (second >= first) second++;
  const [comboA, comboB] = pickContrastPair(rng);
  Object.assign(at(frontier, first), { tileType: comboA, explored: true });
  Object.assign(at(frontier, second), { tileType: comboB, explored: true });

  return [...inner, ...frontier.map((f) => tile(f.q, f.r, 3, f.tileType, f.explored))];
}

/** Places the hidden finds; own generator so the map stream stays untouched. */
export function assignFinds(tiles: readonly Tile[], seed: bigint): Tile[] {
  const result = tiles.map((t) => ({ ...t, eventType: null as string | null }));
  const types = FIND_ORDER.flatMap((type) => Array<string>(config.game.finds.start_pool[type]).fill(type));
  const candidates = result.filter((t) => t.tileType === 'terrain_empty' && (t.ring === 2 || t.ring === 3));

  const rng = generator(seed ^ FIND_SALT);
  for (let i = candidates.length - 1; i > 0; i--) swap(candidates, i, rng.getInt(0, i));
  const ring3 = candidates.findIndex((t) => t.ring === 3);
  if (ring3 > 0) candidates.unshift(...candidates.splice(ring3, 1));

  candidates.slice(0, types.length).forEach((t, k) => (t.eventType = at(types, k)));
  return result;
}

/** Keys "q,r" of the buildable zone for a command center level. Ring 0 always belongs to it. */
export function colonyZone(tiles: readonly Tile[], ccLevel: number): Set<string> {
  const target = config.game.colony_zone_expansion.slice(0, Math.max(0, ccLevel)).reduce((a, b) => a + b, 0);
  const types = new Map(tiles.map((t) => [`${t.q},${t.r}`, t.tileType]));
  const maxRing = Math.max(0, ...tiles.map((t) => t.ring));

  const zone = new Set(['0,0']);
  for (let ring = 1; ring <= maxRing && zone.size - 1 < target; ring++) {
    for (const [q, r] of ringCoords(ring)) {
      if (zone.size - 1 >= target) break;
      const type = types.get(`${q},${r}`);
      if (type === undefined || type === 'terrain_impassable' || type.startsWith('regolith_')) continue;
      zone.add(`${q},${r}`);
    }
  }
  return zone;
}
