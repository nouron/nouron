import { ADDED_SINCE_PHP } from './golden.ts';
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import type { GameState } from '../src/state.ts';
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, type DebugStep, readGolden, replaySols } from './replayHelpers.ts';

const golden = readGolden('api-reads');
applyOverrides(golden.overrides);

/** Endpoints compared so far. */
const PORTED = ['/sol/remaining-ap', '/shell', '/colony/buildings/available', '/colony'];

/** Left out: database ids and timestamps, the Laravel account, and what arrives with a later step. */
const SKIP: Partial<Record<string, string[]>> = {
  '/shell': ['username', 'locale', 'is_admin', 'unread_nexus_count'],
  '/colony': ['merchantVisit', 'merchantItems', 'colony'],
};
const DB_COLUMNS = new Set(['id', 'colony_id', 'created_at', 'updated_at']);

function debug(state: GameState, step: DebugStep): GameState {
  const next = hangarDebug(state, step);
  const { find } = step as { find?: { q: number; r: number; kind: string; scanned: boolean } };
  const tile = find && next.tiles.find((t) => t.q === find.q && t.r === find.r);
  if (tile) Object.assign(tile, { eventType: find.kind, isDeepScanned: find.scanned });
  return next;
}

type Json = unknown;
const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null;

/** The first place where two JSON values differ. PHP writes an empty object as `[]`. */
function firstDiff(got: Json, want: Json, path: string): string | null {
  if (isObject(got) && isObject(want)) {
    for (const key of new Set([...Object.keys(got), ...Object.keys(want)])) {
      if (ADDED_SINCE_PHP.has(key)) continue;
      if (path.includes('/colony .tiles.') && DB_COLUMNS.has(key)) continue;
      const diff = firstDiff(got[key], want[key], `${path}.${key}`);
      if (diff) return diff;
    }
    return null;
  }
  return got === want ? null : `${path}: got ${JSON.stringify(got)}, PHP ${JSON.stringify(want)}`;
}

function comparable(path: string, body: Json): Json {
  const copy = structuredClone(body) as Record<string, Json>;
  for (const key of SKIP[path] ?? []) Reflect.deleteProperty(copy, key);
  if (path === '/shell') {
    // MySQL reorders the keys of the stored breakdown.
    const trust = copy.trust as { sources: { key: string }[] } | undefined;
    trust?.sources.sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  return path === '/colony' ? { tiles: copy.tiles, ...copy } : copy;
}

/** Texts as the recorder's translator writes them: the key and its parameters. */
const texts = new Proxy({}, {});
const t = (key: string, params: Record<string, string | number> = {}): string =>
  Object.keys(params).length === 0 ? `⟦${key}⟧` : `⟦${key}|${JSON.stringify(params)}⟧`;

describe.each(golden.runs)('local API parity, seed $seed', ({ seed, steps }) => {
  it('answers the read endpoints like Laravel', async () => {
    const samples: { state: GameState; api: Record<string, { status: number; body: Json }> }[] = [];
    let i = 0;
    replaySols(seed, steps, debug, (state, before) => {
      const recorded = (steps[i++] as { state: { api?: (typeof samples)[number]['api'] } }).state.api;
      if (recorded) samples.push({ state: structuredClone(state), api: recorded });
      return {
        ...hangarState(state, before),
        finds: state.tiles
          .filter((x) => x.eventType !== null || x.isDeepScanned)
          .sort((a, b) => a.q - b.q || a.r - b.r)
          .map((x) => [x.q, x.r, x.eventType, x.isDeepScanned]),
        ...(recorded ? { api: recorded } : {}),
      };
    });
    expect(samples.length).toBeGreaterThan(10);

    for (const [n, { state, api }] of samples.entries()) {
      const session = {
        run: { id: 1, state, name: '', startedAt: 'x', endedAt: 'x', lastSolDeltas: null, nexusReadUpTo: 0 },
        profile: emptyProfile(),
      };
      const local = createLocalApi(
        { store: memorySessionStore(JSON.stringify(session)), texts, translate: t, newSeed: () => 1, today: () => '' },
        routes,
      );
      for (const path of PORTED) {
        const want = api[path];
        if (!want) throw new Error(`${path} not recorded`);
        const got = await local.handle('GET', path);
        const json = JSON.parse(JSON.stringify(got.body)) as Json;
        const diff = firstDiff(comparable(path, json), comparable(path, want.body), `sample ${String(n)} ${path} `);
        expect(diff).toBeNull();
        expect(got.status).toBe(want.status);
      }
    }
  }, 120_000);
});
