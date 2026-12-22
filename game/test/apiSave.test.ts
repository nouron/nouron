// Saving the game to a file and loading it back (settings screen).
import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';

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
