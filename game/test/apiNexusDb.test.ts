import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

it('serves the data archive like Laravel', async () => {
  const recorded: unknown = JSON.parse(readFileSync(new URL('./golden/api-nexus-db.json', import.meta.url), 'utf8'));
  const session = {
    run: { id: 1, state: newRun(501n), name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  // Texts as the recorder's translator writes them: the key and its parameters.
  const translate = (key: string, params: Record<string, string | number> = {}): string =>
    Object.keys(params).length === 0 ? `⟦${key}⟧` : `⟦${key}|${JSON.stringify(params)}⟧`;
  const api = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  const got = await api.handle('GET', '/nexus-db', null);
  expect(got.status).toBe(200);
  // The archive now carries the narrative texts (2026-12-21); everything else still matches the PHP recording.
  const blank = (v: unknown): unknown =>
    JSON.parse(JSON.stringify(v), (k, x: unknown) => (k === 'description' ? '' : x));
  expect(blank(got.body)).toEqual(blank(recorded));
});
