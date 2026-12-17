import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore } from '../src/api/session.ts';

it('keeps the name and the hint switch in the profile', async () => {
  const store = memorySessionStore();
  const make = () => createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);
  const api = make();

  expect((await api.handle('GET', '/settings')).body).toMatchObject({
    display_name: 'Commander',
    onboarding_hints: true,
  });
  expect((await api.handle('PATCH', '/settings/name', { display_name: '  Ada ' })).status).toBe(200);
  expect((await api.handle('PATCH', '/settings/onboarding', { onboarding_hints: false })).status).toBe(200);
  expect((await make().handle('GET', '/settings')).body).toMatchObject({
    display_name: 'Ada',
    onboarding_hints: false,
  });
});

it.each([
  ['/settings/name', { display_name: '   ' }],
  ['/settings/name', { display_name: 'x'.repeat(51) }],
  ['/settings/onboarding', { onboarding_hints: 'maybe' }],
])('refuses %s with %j', async (path, body) => {
  const api = createLocalApi(
    { store: memorySessionStore(), texts: {}, newSeed: () => 1, today: () => 'today' },
    routes,
  );
  expect((await api.handle('PATCH', path, body)).status).toBe(422);
});

it('switches between German and English', async () => {
  const store = memorySessionStore();
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);

  expect((await api.handle('GET', '/settings')).body).toMatchObject({ locale: 'de', supported_locales: ['de', 'en'] });
  expect((await api.handle('PATCH', '/settings/locale', { locale: 'fr' })).status).toBe(422);
  expect((await api.handle('PATCH', '/settings/locale', { locale: 'en' })).status).toBe(200);
  expect((await api.handle('GET', '/settings')).body).toMatchObject({ locale: 'en' });
});
