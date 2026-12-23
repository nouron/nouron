import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';

function setup() {
  let seed = 41;
  return createLocalApi(
    { store: memorySessionStore(), texts: {}, newSeed: () => ++seed, today: () => '16.12.2026' },
    routes,
  );
}

const lobby = async (api: ReturnType<typeof setup>) =>
  (await api.handle('GET', '/lobby')).body as {
    active: { id: number; colony_name: string; current_sol: number; started_at: string | null }[];
    pending: { id: number; colony_name: string }[];
    finished: { id: number; status: string }[];
    finishedRuns: { id: number; total_objectives: number; completed_objectives: number }[];
    allowMultiple: boolean;
    resultRunId: number | null;
    rules: Record<string, number>;
  };

describe('local lobby', () => {
  it('has nothing on first visit', async () => {
    expect(await lobby(setup())).toMatchObject({
      active: [],
      pending: [],
      finished: [],
      finishedRuns: [],
      allowMultiple: false,
      resultRunId: null,
    });
  });

  // The cards "So funktioniert ein Run" show these values, so they always match the rules.
  it('names the rules of a run without a run', async () => {
    const { run } = config.game;
    expect((await lobby(setup())).rules).toEqual({
      sols: run.tick_limit,
      deadline: run.phase1_deadline_sol,
      trust: run.trust_fail_threshold,
      debt: run.nexus_debt_fail_threshold,
    });
  });

  it('creates a pending run, renames and starts it', async () => {
    const api = setup();
    expect((await api.handle('POST', '/run/new', {})).body).toMatchObject({ ok: true });
    expect((await lobby(api)).pending).toMatchObject([{ id: 1 }]);
    expect((await api.handle('GET', '/shell')).body).toMatchObject({ in_active_run: false });

    expect(await api.handle('PATCH', '/colony/name', { name: 'Neu Ulm' })).toEqual({ status: 200, body: { ok: true } });
    expect(await api.handle('POST', '/lobby/start', {})).toEqual({ status: 200, body: { ok: true } });
    expect((await lobby(api)).active).toMatchObject([
      { id: 1, colony_name: 'Neu Ulm', current_sol: 1, started_at: '16.12.2026' },
    ]);
    expect((await api.handle('GET', '/shell')).body).toMatchObject({ in_active_run: true });
    expect((await api.handle('GET', '/colony')).status).toBe(200);
  });

  it.each(['x', '', 'a'.repeat(51), '<b>', 'a{b}'])('refuses the colony name %j', async (name) => {
    const api = setup();
    await api.handle('POST', '/run/new', {});
    const res = await api.handle('PATCH', '/colony/name', { name });
    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('errors.name');
  });

  it('brings dismissed hints back in the next run', async () => {
    const store = memorySessionStore();
    const api = createLocalApi({ store, texts: {}, newSeed: () => 41, today: () => '17.12.2026' }, routes);
    await api.handle('POST', '/run/new', {});
    await api.handle('POST', '/lobby/start', {});
    const session = JSON.parse((await store.load()) ?? '') as { profile: { dismissed: string[] } };
    session.profile.dismissed = ['hint_repair', 'visit_hangar', 'built_bar', 'harvester_move_shown'];
    await store.save(JSON.stringify(session));

    const again = createLocalApi({ store, texts: {}, newSeed: () => 42, today: () => '17.12.2026' }, routes);
    await again.handle('POST', '/lobby/1/abandon', {});
    await again.handle('POST', '/run/new', {});
    const after = JSON.parse((await store.load()) ?? '') as { profile: { dismissed: string[] } };
    expect(after.profile.dismissed).toEqual([]);
  });

  it('refuses a second run while one is open', async () => {
    const api = setup();
    await api.handle('POST', '/run/new', {});
    expect(await api.handle('POST', '/run/new', {})).toMatchObject({ status: 422, body: { ok: false } });
  });

  it('refuses to start without a pending run', async () => {
    expect((await setup().handle('POST', '/lobby/start', {})).status).toBe(404);
  });

  it('keeps an abandoned run as result and allows the next one', async () => {
    const api = setup();
    await api.handle('POST', '/run/new', {});
    await api.handle('POST', '/lobby/start', {});
    expect((await api.handle('GET', '/run/1/result')).status).toBe(409);
    expect(await api.handle('POST', '/lobby/1/abandon', {})).toMatchObject({ status: 200, body: { ok: true } });
    expect(await api.handle('POST', '/lobby/1/abandon', {})).toMatchObject({ status: 422, body: { ok: false } });

    const after = await lobby(api);
    expect(after).toMatchObject({ active: [], pending: [], finished: [{ id: 1, status: 'failed' }], resultRunId: 1 });
    expect(after.finishedRuns).toMatchObject([{ id: 1, completed_objectives: 0 }]);
    const result = await api.handle('GET', '/run/1/result');
    expect(result).toMatchObject({
      status: 200,
      body: { id: 1, status: 'failed', fail_reason: 'abandoned', score: 0, current_tick: 0 },
    });

    expect((await api.handle('POST', '/run/new', {})).status).toBe(200);
    expect(await lobby(api)).toMatchObject({ pending: [{ id: 2 }], finished: [{ id: 1 }], resultRunId: null });
    expect((await api.handle('GET', '/run/1/result')).status).toBe(200);
    expect((await api.handle('GET', '/run/99/result')).status).toBe(404);
  });
});
