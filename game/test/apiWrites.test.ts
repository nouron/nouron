import { ADDED_SINCE_PHP } from './golden.ts';
import { config } from '../src/data.ts';
import { beforeAll, describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import texts from '../src/data/lang/de.json' with { type: 'json' };
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore, parseSession, type Session } from '../src/api/session.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { hangarDebug } from './hangarHelpers.ts';
import { applyOverrides, applyRowGrants, type DebugStep, readGolden } from './replayHelpers.ts';

function hangarGrants(state: GameState, step: DebugStep): GameState {
  const next = hangarDebug(state, step);
  const { find } = step as { find?: { q: number; r: number; kind: string; scanned: boolean } };
  const tile = find && next.tiles.find((x) => x.q === find.q && x.r === find.r);
  if (tile) Object.assign(tile, { eventType: find.kind, isDeepScanned: find.scanned });
  return next;
}

// The colony screen with its actions, then the other ported screens with theirs.
const goldens = ['api-writes', 'api-screens', 'api-hangar', 'api-cantina', 'api-cantina-rare'].map((name) => ({
  name,
  ...readGolden(name),
}));
// Each recording has its own config overrides.
const pristine = structuredClone(config.game);
/** In place: modules may hold on to parts of the config. */
function restore(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const key of Object.keys(target)) if (!(key in source)) Reflect.deleteProperty(target, key);
  for (const [key, value] of Object.entries(source)) {
    const current = target[key];
    if (typeof value === 'object' && value !== null && typeof current === 'object' && current !== null) {
      restore(current as Record<string, unknown>, value as Record<string, unknown>);
    } else target[key] = structuredClone(value);
  }
}

type Json = unknown;
interface Call {
  method: string;
  path: string;
  body: Json;
  status: number;
  response: Json;
}

const DB_COLUMNS = new Set(['id', 'colony_id', 'created_at', 'updated_at']);
const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null;

/** The first place where two JSON values differ. */
function firstDiff(got: Json, want: Json, path: string): string | null {
  if (isObject(got) && isObject(want)) {
    for (const key of new Set([...Object.keys(got), ...Object.keys(want)])) {
      if (ADDED_SINCE_PHP.has(key)) continue;
      if ((/\.(tiles?|entries)(\.\d+)?$/.test(path) || path.endsWith('.advisor')) && DB_COLUMNS.has(key)) continue;
      const diff = firstDiff(got[key], want[key], `${path}.${key}`);
      if (diff) return diff;
    }
    return null;
  }
  // Card texts moved: the cards show the factual text, the narrative one went to the data archive (2026-12-21).
  if (path.endsWith('.description') && typeof got === 'string' && /desc/.test(got)) return null;
  // Laravel's run id comes from its database; the local run is number 1.
  if (typeof want === 'string' && path.endsWith('.result_url')) want = want.replace(/\d+$/, '1');
  return got === want ? null : `${path}: got ${JSON.stringify(got)}, PHP ${JSON.stringify(want)}`;
}

/** Texts as the recorder's translator writes them: the key and its parameters, slashes escaped like PHP does. */
const t = (key: string, params: Record<string, string | number> = {}): string =>
  Object.keys(params).length === 0 ? `⟦${key}⟧` : `⟦${key}|${JSON.stringify(params).replaceAll('/', '\\/')}⟧`;

describe.each(goldens)('$name', ({ name, overrides, runs }) => {
  beforeAll(() => {
    restore(config.game, pristine);
    applyOverrides(overrides);
  });
  const grants = name === 'api-hangar' ? hangarGrants : applyRowGrants;
  describe.each(runs)('seed $seed', ({ seed, steps }) => {
    it('answers like Laravel', async () => {
      let session: Session = {
        run: {
          id: 1,
          state: newRun(BigInt(seed)),
          name: '',
          startedAt: 'x',
          endedAt: null,
          lastSolDeltas: null,
          nexusReadUpTo: 0,
        },
        profile: emptyProfile(),
      };
      let compared = 0;
      for (const [index, recorded] of steps.entries()) {
        const { api: calls } = recorded.state as { api: Call[] };
        const step = recorded.step as Action | DebugStep | { type: 'dismiss' };
        // A step without a recorded action request is applied directly; screens are read afterwards.
        if (calls.every((c) => c.method === 'GET')) {
          const run = session.run;
          if (!run || step.type === 'dismiss') throw new Error(`step ${String(index)} has no call`);
          if (step.type === 'grant') run.state = grants(run.state, step);
          else {
            const outcome = act(run.state, step.type === 'sol' ? { type: 'endSol' } : step);
            if (outcome.ok) run.state = outcome.state;
          }
          // The cantina recordings read their screens after the step, the older ones before it.
          if (!name.startsWith('api-cantina')) continue;
        }
        for (const call of calls) {
          const store = memorySessionStore(JSON.stringify(session));
          const local = createLocalApi({ store, texts, translate: t, newSeed: () => 1, today: () => 'today' }, routes);
          // Laravel addresses an advisor by its row id, the local API by its type.
          const who = (step as { personellId?: number }).personellId;
          const path = call.path.replace(/^\/advisors\/\d+/, `/advisors/${String(who)}`);
          const got = await local.handle(call.method, path, call.body);
          const label = `step ${String(index)} ${call.method} ${call.path} ${JSON.stringify(call.body)} `;
          // Laravel's own validation messages are not rebuilt; the status is what the screens use.
          if (!(isObject(call.response) && 'errors' in call.response)) {
            expect(firstDiff(JSON.parse(JSON.stringify(got.body)), call.response, label)).toBeNull();
          }
          expect(got.status, label).toBe(call.status);
          session = parseSession(await store.load());
          compared++;
        }
      }
      expect(compared).toBeGreaterThan(40);
    }, 180_000);
  });
});
