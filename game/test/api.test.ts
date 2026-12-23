import { describe, expect, it } from 'vitest';
import { createLocalApi, type Routes } from '../src/api/index.ts';
import { translator } from '../src/api/i18n.ts';
import { emptyProfile, memorySessionStore, type SessionStore } from '../src/api/session.ts';
import type { GameEvent } from '../src/events.ts';
import { newRun } from '../src/rules/newRun.ts';

const deps = (store: SessionStore) => ({ store, texts: {}, newSeed: () => 1, today: () => '16.12.2026' });
const entry = () => ({
  id: 1,
  state: newRun(1n),
  name: 'Test',
  startedAt: '16.12.2026',
  endedAt: null,
  lastSolDeltas: null,
  nexusReadUpTo: 0,
});
const session = () => JSON.stringify({ run: entry(), profile: emptyProfile() });

const routes: Routes = {
  'GET /credits': ({ session: s }) => ({ body: { credits: s.run?.state.resources.credits } }),
  'POST /spend/:amount': ({ session: s, params }) => {
    if (s.run) s.run.state.resources.credits -= Number(params.amount);
    return { body: { ok: true } };
  },
  'POST /refuse': ({ session: s }) => {
    if (s.run) s.run.state.resources.credits = 0;
    return { status: 422, body: { ok: false } };
  },
  'POST /sol/next': ({ session: s }) => {
    if (s.run) s.run.state.tick += 1;
    return { body: {} };
  },
  'GET /tick': ({ session: s }) => ({ body: { tick: s.run?.state.tick } }),
};

describe('local api', () => {
  it('answers 404 for an unknown path', async () => {
    const api = createLocalApi(deps(memorySessionStore()), routes);
    expect((await api.handle('GET', '/nope')).status).toBe(404);
  });

  it('runs ordinary calls one after the other', async () => {
    const api = createLocalApi(deps(memorySessionStore(session())), routes);
    const before = (await api.handle('GET', '/credits')).body as { credits: number };
    await Promise.all([api.handle('POST', '/spend/10'), api.handle('POST', '/spend/5')]);
    expect((await api.handle('GET', '/credits')).body).toEqual({ credits: before.credits - 15 });
  });

  it('refuses a second Sol change while one is running', async () => {
    const api = createLocalApi(deps(memorySessionStore(session())), routes);
    const both = await Promise.all([api.handle('POST', '/sol/next'), api.handle('POST', '/sol/next')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)?.body).toEqual({ error: 'sol_advance_in_progress' });
    expect((await api.handle('GET', '/tick')).body).toEqual({ tick: 1 });
  });

  it('keeps nothing of a refused call', async () => {
    const api = createLocalApi(deps(memorySessionStore(session())), routes);
    const before = (await api.handle('GET', '/credits')).body;
    expect((await api.handle('POST', '/refuse')).status).toBe(422);
    expect((await api.handle('GET', '/credits')).body).toEqual(before);
  });
});

describe('session', () => {
  it('survives a reload', async () => {
    const store = memorySessionStore(session());
    await createLocalApi(deps(store), routes).handle('POST', '/spend/7');
    const reloaded = createLocalApi(deps(store), routes);
    expect((await reloaded.handle('GET', '/credits')).body).toEqual({ credits: entry().state.resources.credits - 7 });
  });

  it('leaves the state alone when saving fails', async () => {
    const inner = memorySessionStore(session());
    const store: SessionStore = { load: () => inner.load(), save: () => Promise.reject(new Error('quota')) };
    const api = createLocalApi(deps(store), routes);
    await expect(api.handle('POST', '/spend/7')).rejects.toThrow('quota');
    expect((await api.handle('GET', '/credits')).body).toEqual({ credits: entry().state.resources.credits });
  });

  it('does not overwrite a save it cannot read', async () => {
    const store = memorySessionStore('{"run":{"id":"broken"}}');
    const api = createLocalApi(deps(store), routes);
    expect(await api.handle('POST', '/spend/7')).toMatchObject({ status: 422, body: { error: 'save_unreadable' } });
    expect(await store.load()).toBe('{"run":{"id":"broken"}}');
  });

  it('folds a finished run into the profile exactly once', async () => {
    const run = entry();
    run.state.cantina.codex = { gambler: 2 };
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    const api = createLocalApi(deps(store), {
      ...routes,
      'POST /lose': ({ session: s }) => {
        if (s.run) Object.assign(s.run.state.run, { status: 'failed', failReason: 'time_limit' });
        return { body: {} };
      },
    });
    await api.handle('POST', '/lose');
    await api.handle('POST', '/spend/1');
    const saved = JSON.parse((await store.load()) ?? '') as { profile: ReturnType<typeof emptyProfile> };
    expect(saved.profile.codex).toEqual({ gambler: 2 });
    expect(saved.profile.finishedRuns).toHaveLength(1);
    expect(saved.profile.finishedRuns[0]).toMatchObject({ id: 1, status: 'failed', endedAt: '16.12.2026' });
  });

  it('remembers that a danger has struck', async () => {
    const run = entry();
    run.state.events.push({ tick: 0, event: 'encounter.plague_triggered', area: 'encounter' } as GameEvent);
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    await createLocalApi(deps(store), routes).handle('POST', '/spend/1');
    expect(JSON.parse((await store.load()) ?? '')).toMatchObject({ profile: { encounterSeen: true } });
  });
});

describe('translator', () => {
  const t = translator({ colony: { hello: 'Sol :sol in :name', nested: { a: 'tief' } } });
  it('replaces placeholders like the frontend', () => {
    expect(t('colony.hello', { sol: 3, name: 'Nord' })).toBe('Sol 3 in Nord');
    expect(t('colony.nested.a')).toBe('tief');
    expect(t('colony.missing')).toBe('colony.missing');
  });
});
