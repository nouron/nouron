// Random outer rings, colony zone and find placement.
// The order of rng draws is part of the behaviour: do not reorder.
import { config } from '../data.ts';
import { generator, type Rng } from '../rng.ts';
import type { GameState, Tile } from '../state.ts';

const RING3_FRONTIER_COUNT = 9;
const FIND_SALT = 0x46494e44n;
const SCENERY_SALT = 0x5343454en;
const DROP_SALT = 0x44524f50n;
/** Largest first: the large find gets the ring-3 preference. */
const FIND_ORDER = ['find_large', 'find_medium', 'find_small', 'find_false'] as const;

// y3_d3 (highest yield and deposit) is deliberately missing.
const COMBOS = ['y1_d1', 'y1_d2', 'y1_d3', 'y2_d1', 'y2_d2', 'y2_d3', 'y3_d1', 'y3_d2'].map((c) => `regolith_${c}`);

type Coord = [q: number, r: number];

/** Array access that fails loudly instead of yielding undefined. */
function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new RangeError(`index ${index} out of bounds`);
  return value;
}

function swap(list: unknown[], i: number, j: number): void {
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
    isScenery: false,
    isExplored,
    isDeepScanned: false,
    resourceAmount: resourceMax,
    resourceMax,
    findAmount: null,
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

/**
 * The wider map: the wings of ring 3 that the frontier left open and an arc of ring 4 on each side. Own generator,
 * so the old map stays as it was. The mix is that of ring 3, regolith deposits included: only the harvester can
 * be placed here. Ring-4 tiles drop out now and then.
 */
export function sceneryTiles(seed: bigint, existing: readonly Tile[]): Tile[] {
  const { ring3_min_x: min3, ring4_min_x: min4, ring4_gap_pct: gap } = config.game.colony.scenery;
  const rng = generator(seed ^ SCENERY_SALT);
  const taken = new Set(existing.map((t) => `${t.q},${t.r}`));
  const result: Tile[] = [];
  for (const [ring, min] of [
    [3, min3],
    [4, min4],
  ] as const) {
    for (const [q, r] of ringCoords(ring)) {
      if (Math.abs(q + r / 2) < min || taken.has(`${q},${r}`)) continue;
      // Always draw, so that the stream does not depend on which tiles exist.
      const [roll, comboRoll, gapRoll] = [rng.getInt(0, 99), rng.getInt(0, 99), rng.getInt(0, 99)];
      if (ring === 4 && gapRoll < gap) continue;
      result.push({ ...tile(q, r, ring, tileTypeFor(3, roll, comboRoll)), isScenery: true });
    }
  }
  return result;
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

/** Hides the extra finds on the scenery tiles; a third generator, so the start-pool finds stay where they were. */
function assignSceneryFinds(tiles: readonly Tile[], seed: bigint): Tile[] {
  const result = tiles.map((t) => ({ ...t, eventType: null as string | null }));
  const types = FIND_ORDER.flatMap((type) =>
    Array<string>((config.game.finds.scenery_pool as Partial<Record<string, number>>)[type] ?? 0).fill(type),
  );
  const candidates = result.filter((t) => t.tileType === 'terrain_empty');
  const rng = generator(seed ^ SCENERY_SALT ^ FIND_SALT);
  for (let i = candidates.length - 1; i > 0; i--) swap(candidates, i, rng.getInt(0, i));
  candidates.slice(0, types.length).forEach((t, k) => (t.eventType = at(types, k)));
  return result;
}

/** Everything outside the core: the old outer ring with its finds plus the scenery with its extra finds. */
export function mapTiles(seed: bigint): Tile[] {
  const outer = outerRingTiles(seed);
  return [...assignFinds(outer, seed), ...assignSceneryFinds(sceneryTiles(seed, outer), seed)];
}

/** Keys "q,r" of the colony zone for a command center level. Ring 0 always belongs to it, hazard zones cost a site. */
export function colonyZone(tiles: readonly Tile[], ccLevel: number): Set<string> {
  const target = config.game.colony_zone_expansion.slice(0, Math.max(0, ccLevel)).reduce((a, b) => a + b, 0);
  const ground = tiles.filter((t) => !t.isScenery);
  const types = new Map(ground.map((t) => [`${t.q},${t.r}`, t.tileType]));
  const maxRing = Math.max(0, ...ground.map((t) => t.ring));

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

/** Turns the hazard zones above the limit into free ground, counted over the fully grown colony zone. */
export function limitZoneHazards(tiles: readonly Tile[]): Tile[] {
  const zone = colonyZone(tiles, config.game.colony_zone_expansion.length);
  let left: number = config.game.colony.zone_hazards_max;
  return tiles.map((t) =>
    t.tileType === 'terrain_hazard' && zone.has(`${t.q},${t.r}`) && left-- <= 0
      ? { ...t, tileType: 'terrain_empty' }
      : t,
  );
}

/** The Nexus misses the colony: its crates come down on free ground outside and send a signal from there. */
export function dropSupplies(state: GameState): void {
  const spots = state.tiles.filter(
    (t) =>
      !t.isColonyZone &&
      t.tileType === 'terrain_empty' &&
      t.eventType === null &&
      !state.buildings.some((b) => b.tileX === t.q && b.tileY === t.r),
  );
  const rng = generator(BigInt(state.seed) ^ DROP_SALT);
  for (let i = spots.length - 1; i > 0; i--) swap(spots, i, rng.getInt(0, i));
  for (const tile of spots.slice(0, config.game.finds.supply_drop.crates)) {
    Object.assign(tile, { eventType: 'find_crate', isExplored: true, isDeepScanned: false, findAmount: null });
  }
}
