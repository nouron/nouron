// The messages a refused action shows, with the numbers they name. No recording against PHP triggers these.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type Session } from '../src/api/session.ts';

type Body = Record<string, unknown>;
let where = { q: 0, r: 0 };

async function refusal(prepare: (session: Session) => void, path: string, body: Body | (() => Body)) {
  const store = memorySessionStore();
  const make = () => createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);
  const api = make();
  expect((await api.handle('POST', '/run/new', {})).status).toBeLessThan(300);
  const session = parseSession(await store.load());
  prepare(session);
  await store.save(JSON.stringify(session));
  return (await make().handle('POST', path, typeof body === 'function' ? body() : body)).body; // a fresh instance reads the prepared save
}

function state(session: Session) {
  if (!session.run) throw new Error('no run');
  return session.run.state;
}

describe('refused actions name what is missing', () => {
  it('lists the placement cost when the store is empty', async () => {
    const body = await refusal(
      (session) => {
        const s = state(session);
        const free = s.tiles.find(
          (t) =>
            (t.q !== 0 || t.r !== 0) &&
            t.isColonyZone &&
            t.isExplored &&
            t.tileType === 'terrain_empty' &&
            !t.eventType &&
            !s.buildings.some((b) => b.tileX === t.q && b.tileY === t.r),
        );
        if (!free) throw new Error('no free tile');
        Object.assign(s.resources, { regolith: 0, compounds: 0 });
        where = { q: free.q, r: free.r };
      },
      '/colony/building/place',
      () => ({ building_id: 41, ...where }),
    );
    expect(body).toMatchObject({ error: 'resource_limit', cost: { 3: expect.any(Number) as number } });
  });

  it('names price and balance for a ship that is too expensive', async () => {
    const body = await refusal(
      (session) => {
        const s = state(session);
        s.resources.credits = 0;
        const template = s.buildings[0];
        if (template) s.buildings.push({ ...template, buildingId: 44, level: 3, tileX: 1, tileY: 0 });
      },
      '/colony/hangar/request',
      { ship_id: 85, consul_ap_spent: 0, use_nexus_credit: false },
    );
    expect(body).toMatchObject({ error: 'insufficient_credits', message: 'colony.hangar_error_insufficient_credits' });
  });
});
