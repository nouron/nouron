// What the screens ask the local API: shapes of the answers and the effect of the commands, on a fresh run.
// Handwritten, fixed expectations; the full answers are frozen in apiSnapshots.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import { config } from '../src/data.ts';

type Body = Record<string, unknown>;

async function start() {
  const store = memorySessionStore();
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);
  expect((await api.handle('POST', '/run/new', {})).status).toBe(200);
  const get = async (path: string) => {
    const r = await api.handle('GET', path);
    expect(r.status, path).toBe(200);
    return r.body as Body;
  };
  const post = async (path: string, body: object = {}) => {
    const r = await api.handle('POST', path, body);
    return { status: r.status, body: r.body as Body };
  };
  const state = async () => {
    const run = parseSession(await store.load()).run;
    if (!run) throw new Error('no run');
    return run.state;
  };
  return { get, post, state };
}

describe('every screen answers on a fresh run', () => {
  it.each([
    ['/colony', ['tiles', 'buildings', 'buildingCatalog', 'apAvailable']],
    ['/colony/buildings/available', ['buildings']],
    ['/command-center', ['colonists', 'phaseProgress', 'stipendTiers', 'currentSol', 'advisors']],
    ['/cantina', ['offers', 'barLevel', 'currentSol', 'merchantItems']],
    ['/hangar', ['slots', 'shipTypes', 'shipCosts', 'trainingFamilies']],
    ['/shell', ['current_sol', 'sol_limit', 'resource_bar_possessions']],
    ['/sol/remaining-ap', ['colonyAp', 'total']],
    ['/comm-log', ['entries', 'unreadCount']],
    ['/codex', ['characters']],
    ['/techtree', ['phases', 'edges']],
    ['/advisors', ['slots', 'slotInfo']],
    ['/lobby', ['active', 'pending', 'finished']],
    ['/settings', ['locale', 'supported_locales']],
    ['/nexus-db', ['buildings', 'knowledge', 'ships', 'advisors']],
  ] as const)('GET %s', async (path, keys) => {
    const { get } = await start();
    const body = await get(path);
    for (const key of keys) expect(body, path).toHaveProperty(key);
  });

  it('the shell and the command center agree with the state about the Sol', async () => {
    const { get, state } = await start();
    const s = await state();
    expect((await get('/shell'))['current_sol']).toBe(s.tick + 1);
    expect((await get('/command-center'))['currentSol']).toBe(s.tick + 1);
  });

  it('the colony lists the three start buildings with their tiles', async () => {
    const { get } = await start();
    const buildings = (await get('/colony'))['buildings'] as { buildingId?: number; building_id?: number }[];
    expect(buildings).toHaveLength(3);
  });

  it('an unknown route is a 404 and a screen without a run is refused', async () => {
    const api = createLocalApi({ store: memorySessionStore(), texts: {}, newSeed: () => 1, today: () => 'x' }, routes);
    expect((await api.handle('GET', '/no/such/route')).status).toBe(404);
    expect((await api.handle('GET', '/colony')).status).toBeGreaterThanOrEqual(400);
  });
});

describe('commands', () => {
  it('a stipend costs Credits once per Sol', async () => {
    const { post, state } = await start();
    const credits = (await state()).resources.credits;
    const first = await post('/colony/stipend', { tier: 'small' });
    expect(first).toMatchObject({
      status: 200,
      body: { ok: true, tier: 'small', cost: config.game.stipend.tiers.small.cost },
    });
    expect((await state()).resources.credits).toBe(credits - config.game.stipend.tiers.small.cost);
    const again = await post('/colony/stipend', { tier: 'large' });
    expect(again.status).toBe(422);
    expect(again.body['error']).toBe('stipend_already_used');
    expect((await state()).resources.credits).toBe(credits - config.game.stipend.tiers.small.cost);
  });

  it('Nexus commands name the missing requirement and change nothing', async () => {
    const { post, state } = await start();
    const before = JSON.stringify(await state());
    expect((await post('/colony/nexus/import-compounds', { amount: 1 })).body['error']).toBe('uplink_required');
    expect((await post('/colony/nexus/deliver')).body['error']).toBe('delivery_not_active');
    expect((await post('/colony/nexus/repay')).body['error']).toBe('repayment_not_active');
    expect(JSON.stringify(await state())).toBe(before);
  });

  it('bar, merchant and hangar commands are refused before those buildings exist', async () => {
    const { post } = await start();
    for (const path of [
      '/colony/bar/accept/1',
      '/colony/bar/negotiate/1',
      '/colony/bar/accept-encounter/1',
      '/colony/bar/talk-to-bartender',
      '/colony/bar/concern/1',
      '/colony/bar/information-encounter/1',
      '/colony/merchant/buy/1',
      '/colony/hangar/request',
      '/colony/hangar/1/recall',
    ]) {
      const r = await post(path, { item: 'repair_kit', knowledge_id: 1, ship_id: 85, bay: 1 });
      expect(r.status, path).toBeGreaterThanOrEqual(400);
      expect(r.status, path).toBeLessThan(500);
    }
  });

  it('exploring a tile costs AP, opens the tile and is refused the second time', async () => {
    const { get, post, state } = await start();
    const s = await state();
    const tile = s.tiles.find((t) => t.ring === 2 && !t.isExplored && !t.isScenery && t.eventType === null);
    if (!tile) throw new Error('no tile');
    const ap = (await get('/sol/remaining-ap'))['total'] as number;
    const first = await post('/colony/tile/explore', { q: tile.q, r: tile.r });
    expect(first.status).toBe(200);
    expect((await state()).tiles.find((t) => t.q === tile.q && t.r === tile.r)?.isExplored).toBe(true);
    expect(((await get('/sol/remaining-ap'))['total'] as number) < ap).toBe(true);
    expect((await post('/colony/tile/explore', { q: tile.q, r: tile.r })).status).toBe(422);
  });

  it('the end of a Sol moves the Sol on and reports it', async () => {
    const { post, state } = await start();
    const tick = (await state()).tick;
    const r = await post('/sol/next');
    expect(r).toMatchObject({
      status: 200,
      body: { completed_sol: tick + 1, next_sol: tick + 2, run_status: 'active' },
    });
    expect((await state()).tick).toBe(tick + 1);
    expect(Array.isArray(r.body['groups'])).toBe(true);
  });

  it('a hint dismissal needs the hint named', async () => {
    const { post } = await start();
    expect((await post('/hint/dismiss')).status).toBe(422);
  });
});
