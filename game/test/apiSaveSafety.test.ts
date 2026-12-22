// Two tabs on one save, and a save the game cannot read.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type SessionStore } from '../src/api/session.ts';

const open = (store: SessionStore) =>
  createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => '01.01.2000' }, routes);
const name = async (store: SessionStore) => parseSession(await store.load()).profile.name;
const rename = (display_name: string) => ['PATCH', '/settings/name', { display_name }] as const;

describe('two tabs', () => {
  it('a change in one tab survives a later save from the other', async () => {
    const store = memorySessionStore();
    const a = open(store);
    const b = open(store);
    await b.handle('GET', '/settings');
    await a.handle(...rename('from A'));
    await b.handle('PATCH', '/settings/onboarding', { onboarding_hints: false });

    expect(await name(store)).toBe('from A');
    expect(parseSession(await store.load()).profile.hintsEnabled).toBe(false);
  });

  it('calls of both tabs run one after the other under the store lock', async () => {
    let chain: Promise<unknown> = Promise.resolve();
    const store: SessionStore = {
      ...memorySessionStore(),
      exclusive: (work) => {
        const result = chain.then(work);
        chain = result.catch(() => undefined);
        return result;
      },
    };
    await Promise.all([
      open(store).handle(...rename('from A')),
      open(store).handle('PATCH', '/settings/onboarding', { onboarding_hints: false }),
    ]);

    expect(await name(store)).toBe('from A');
    expect(parseSession(await store.load()).profile.hintsEnabled).toBe(false);
  });
});

describe('unreadable save', () => {
  const broken = '{"run":1}';

  it('is reported by code and left untouched', async () => {
    const store = memorySessionStore(broken);
    const res = await open(store).handle('GET', '/shell');

    expect(res).toMatchObject({ status: 422, body: { error: 'save_unreadable' } });
    expect(await store.load()).toBe(broken);
  });

  it('can still be downloaded as it is', async () => {
    const res = await open(memorySessionStore(broken)).handle('GET', '/save');

    expect(res).toEqual({ status: 200, body: { save: broken } });
  });

  it('is replaced by a readable file, not by an unreadable one', async () => {
    const good = memorySessionStore();
    await open(good).handle(...rename('backup'));
    const store = memorySessionStore(broken);
    const api = open(store);

    expect((await api.handle('PUT', '/save', { save: 'nonsense' })).status).toBe(422);
    // The rejected file must not turn the broken save into an empty game.
    expect((await api.handle('GET', '/save')).body).toEqual({ save: broken });
    expect((await api.handle('GET', '/shell')).status).toBe(422);
    expect((await api.handle(...rename('oops'))).status).toBe(422);
    expect(await store.load()).toBe(broken);
    expect((await api.handle('PUT', '/save', { save: await good.load() })).status).toBe(200);
    expect(await name(store)).toBe('backup');
  });

  it('can be discarded for a new start', async () => {
    const store = memorySessionStore(broken);
    const api = open(store);

    expect((await api.handle('DELETE', '/save')).status).toBe(200);
    expect(await name(store)).toBe('Commander');
    expect((await api.handle('GET', '/lobby')).status).toBe(200);
  });
});
