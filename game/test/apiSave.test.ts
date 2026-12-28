// Saving the game to a file and loading it back (settings screen).
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore, parseSession, type Session } from '../src/api/session.ts';

const make = (store = memorySessionStore()) => ({
  store,
  api: createLocalApi({ store, texts: {}, newSeed: () => 7, today: () => 'today' }, routes),
});

async function saved() {
  const { api } = make();
  await api.handle('POST', '/run/new', {});
  await api.handle('PATCH', '/settings/name', { display_name: 'Ada' });
  return ((await api.handle('GET', '/save')).body as { save: string }).save;
}

it('loads a saved game into another browser', async () => {
  const save = await saved();
  const other = make();

  expect((await other.api.handle('PUT', '/save', { save })).status).toBe(200);
  expect(parseSession(await other.store.load())).toEqual(parseSession(save));
  expect((await other.api.handle('GET', '/settings')).body).toMatchObject({ display_name: 'Ada' });
});

const newer = (save: string) => save.replace('"version":1,"seed"', '"version":99,"seed"');

it.each<[string, (save: string) => unknown]>([
  ['no body', () => undefined],
  ['no save', () => ({})],
  ['not a string', () => ({ save: 7 })],
  ['not JSON', () => ({ save: 'hello' })],
  ['another JSON file', () => ({ save: '{"a":1}' })],
  ['a save of a newer version', (save) => ({ save: newer(save) })],
])('refuses %s and keeps the game', async (_name, body) => {
  const { api, store } = make();
  await api.handle('POST', '/run/new', {});
  const before = await store.load();

  expect((await api.handle('PUT', '/save', body(await saved()))).status).toBe(422);
  expect(await store.load()).toBe(before);
});

describe('loading into a game that was already played', () => {
  type Result = Session['profile']['finishedRuns'][number];
  const result = (over: Partial<Result>): Result => ({
    id: 1,
    status: 'failed',
    name: 'AB-100',
    tick: 20,
    startedAt: '01.12.2026',
    endedAt: '02.12.2026',
    failReason: 'abandoned',
    score: 5,
    objectives: [],
    ...over,
  });

  /** A device with a running run of this name, or without one. */
  async function device(run: string | null, profile: Partial<Session['profile']>) {
    const { api, store } = make();
    await api.handle('POST', '/run/new', {});
    const session = parseSession(await store.load());
    if (run === null) session.run = null;
    else if (session.run) session.run.name = run;
    Object.assign(session.profile, { nextRunId: 5 }, profile);
    await store.save(JSON.stringify(session));
    const read = async () => parseSession(await store.load());
    return { api, store, read, load: async (save: string | null) => api.handle('PUT', '/save', { save }) };
  }

  it('takes the run and its closed hints from the file, name, language and hint switch stay', async () => {
    const here = await device('AA-111', { name: 'Here', locale: 'en', hintsEnabled: false, dismissed: ['a'] });
    const file = await device('BB-222', { name: 'File', dismissed: ['b'] });
    expect((await here.load(await file.store.load())).status).toBe(200);

    const { run, profile } = await here.read();
    expect(run?.name).toBe('BB-222');
    expect(run?.id).toBe(5);
    expect(profile).toMatchObject({
      name: 'Here',
      locale: 'en',
      hintsEnabled: false,
      dismissed: ['b'],
      nextRunId: 6,
    });
  });

  it('keeps the running run if the file has none', async () => {
    const here = await device('AA-111', { dismissed: ['a'] });
    const file = await device(null, { finishedRuns: [result({})] });
    await here.load(await file.store.load());

    const { run, profile } = await here.read();
    expect(run?.name).toBe('AA-111');
    expect(profile.dismissed).toEqual(['a']);
    expect(profile.finishedRuns).toHaveLength(1);
  });

  it('keeps the higher codex count of each figure', async () => {
    const here = await device('AA-111', { codex: { mechanic: 3, doctor: 1 } });
    const file = await device('BB-222', { codex: { mechanic: 2, doctor: 4, smuggler: 1 } });
    await here.load(await file.store.load());
    expect((await here.read()).profile.codex).toEqual({ mechanic: 3, doctor: 4, smuggler: 1 });
  });

  it('joins the results by date, each run once and with its own number', async () => {
    const shared = result({ id: 1 });
    const old = result({ id: 2, name: '', startedAt: null, endedAt: '30.11.2026' }); // from before runs had names
    const here = await device('AA-111', {
      finishedRuns: [old, shared, result({ id: 3, name: 'HH-300', endedAt: '10.12.2026' })],
    });
    const file = await device('BB-222', {
      finishedRuns: [{ ...old, id: 7 }, { ...shared, id: 8 }, result({ id: 3, name: 'FF-400', endedAt: '05.12.2026' })],
    });
    const save = await file.store.load();
    await here.load(save);
    await here.load(save); // again changes nothing

    const { profile, run } = await here.read();
    expect(profile.finishedRuns.map((r) => r.name)).toEqual(['', 'AB-100', 'FF-400', 'HH-300']);
    const ids = [...profile.finishedRuns.map((r) => r.id), run?.id];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a run played on from an older file counts once: newest result, codex not added again', async () => {
    const here = await device('AA-111', {});
    const running = await here.read();
    if (running.run) running.run.state.cantina.codex = { mechanic: 2 };
    const file = JSON.stringify(running);
    await here.store.save(file);
    const end = async () => {
      const id = (await here.read()).run?.id ?? 0;
      expect((await here.api.handle('POST', `/lobby/${String(id)}/abandon`)).status).toBe(200);
    };
    await end();
    await here.load(file);
    const body = (await here.api.handle('GET', '/codex')).body as {
      characters: { slug: string; unlocked: number[] }[];
    };
    expect(body.characters.find((c) => c.slug === 'mechanic')?.unlocked).toEqual([1, 2]);
    await end();

    const { profile } = await here.read();
    expect(profile.finishedRuns).toHaveLength(1);
    expect(profile.codex).toEqual({ mechanic: 2 });
  });
});

it('a reset deletes run, results and codex, only the language stays', async () => {
  const { api, store } = make();
  await api.handle('POST', '/run/new', {});
  await api.handle('PATCH', '/settings/name', { display_name: 'Ada' });
  await api.handle('PATCH', '/settings/locale', { locale: 'en' });
  const session = parseSession(await store.load());
  session.profile.codex = { mechanic: 3 };
  await store.save(JSON.stringify(session));

  expect((await api.handle('DELETE', '/save')).status).toBe(200);
  expect(parseSession(await store.load())).toEqual({ run: null, profile: { ...emptyProfile(), locale: 'en' } });
});
