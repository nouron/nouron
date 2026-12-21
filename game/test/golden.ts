// Recordings of the former PHP game (test/golden). They stay as frozen regression tests; after a deliberate
// rule change, record them anew from this core: UPDATE_GOLDENS=1 npx vitest run  — and review the diff.
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, expect } from 'vitest';
import { config } from '../src/data.ts';

/** Fields the cards gained after the PHP recordings (advisor slots, building rows and techtree items); not compared. */
export const ADDED_SINCE_PHP = new Set([
  'dismissed_this_tick',
  'effects_current_level',
  'tier_label',
  'workplaces',
  'first_visit',
  'required_list',
]);

export const UPDATING = process.env['UPDATE_GOLDENS'] === '1';

const loaded: [URL, unknown][] = [];
let changed = false;

/** Big values break into one element per line, so git shows a changed step as one changed line. */
export function formatGolden(value: unknown, depth = 0): string {
  const inline = JSON.stringify(value);
  if (depth >= 6 || typeof value !== 'object' || value === null || inline.length <= 1500) return inline;
  if (Array.isArray(value)) return `[\n${value.map((v) => formatGolden(v, depth + 1)).join(',\n')}\n]`;
  const entries = Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}:${formatGolden(v, depth + 1)}`);
  return `{\n${entries.join(',\n')}\n}`;
}

/** Read at run time: imported, tsc would infer a type from megabytes of JSON. */
export function loadGolden(name: string): unknown {
  const file = new URL(`./golden/${name}.json`, import.meta.url);
  const data = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  if (UPDATING) {
    loaded.push([file, data]);
    if (loaded.length === 1) {
      afterAll(() => {
        if (changed) for (const [path, value] of loaded) writeFileSync(path, formatGolden(value) + '\n');
      });
    }
  }
  return data;
}

/** Compares with the recording; while updating, a difference replaces the recorded value instead. */
export function matchGolden(actual: unknown, recorded: unknown, record: (value: unknown) => void, label = ''): void {
  if (!UPDATING) {
    expect(actual, label).toEqual(recorded);
    return;
  }
  const now: unknown = JSON.parse(JSON.stringify(actual));
  if (isDeepStrictEqual(now, recorded)) return;
  record(now);
  changed = true;
}

/**
 * The recordings were made on the old map. The wider map (stage 6, scenery.test.ts) is switched off for them:
 * no scenery tiles, no extra finds, no ring-4 explore cost. Vitest isolates every test file, so call it in each.
 */
export function useOldMap(): void {
  const { scenery, explore_cost_per_ring: perRing } = config.game.colony;
  scenery.ring3_min_x = 99;
  scenery.ring4_min_x = 99;
  for (const type of Object.keys(config.game.finds.scenery_pool)) {
    (config.game.finds.scenery_pool as Record<string, number>)[type] = 0;
  }
  Reflect.deleteProperty(perRing, 4);
}
