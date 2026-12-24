import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { runName } from '../src/api/lobby.ts';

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
    finishedRuns: {
      id: number;
      name: string;
      status: string;
      total_objectives: number;
      completed_objectives: number;
    }[];
    allowMultiple: boolean;
    resultRunId: number | null;
    rules: Record<string, number>;
  };

describe('local lobby', () => {
  it('has nothing on first visit', async () => {
    expect(await lobby(setup())).toMatchObject({
      active: [],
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

  it('starts a new run at once, under a generated name', async () => {
    const api = setup();
    expect((await api.handle('POST', '/run/new', {})).body).toMatchObject({ ok: true });
    expect((await lobby(api)).active).toMatchObject([
      { id: 1, colony_name: runName(42n), current_sol: 1, started_at: '16.12.2026' },
    ]);
    expect((await api.handle('GET', '/shell')).body).toMatchObject({ in_active_run: true });
    expect((await api.handle('GET', '/colony')).body).toMatchObject({ colony: { name: runName(42n) } });
  });

  it('names a run by its seed: two letters, none of them I or O, and three digits', () => {
    const names = Array.from({ length: 500 }, (_, seed) => runName(BigInt(seed)));
    for (const name of names) expect(name).toMatch(/^[A-HJ-NP-Z]{2}-[1-9]\d{2}$/);
    expect(runName(7n)).toBe(runName(7n));
    expect(new Set(names).size).toBeGreaterThan(490);
  });

  it('shows the number of a run that has no name yet', async () => {
    const api = setup();
    await api.handle('POST', '/run/new', {});
    const { save } = (await api.handle('GET', '/save')).body as { save: string };
    const old = JSON.parse(save) as { run: { name: string; startedAt: string | null } };
    Object.assign(old.run, { name: '', startedAt: null });
    expect((await api.handle('PUT', '/save', { save: JSON.stringify(old) })).status).toBe(200);
    expect((await lobby(api)).active).toMatchObject([{ colony_name: 'lobby.run_number' }]);
  });

  it('brings dismissed hints back in the next run', async () => {
    const store = memorySessionStore();
    const api = createLocalApi({ store, texts: {}, newSeed: () => 41, today: () => '17.12.2026' }, routes);
    await api.handle('POST', '/run/new', {});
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

  it('keeps an abandoned run as result and allows the next one', async () => {
    const api = setup();
    await api.handle('POST', '/run/new', {});
    expect((await api.handle('GET', '/run/1/result')).status).toBe(409);
    expect(await api.handle('POST', '/lobby/1/abandon', {})).toMatchObject({ status: 200, body: { ok: true } });
    expect(await api.handle('POST', '/lobby/1/abandon', {})).toMatchObject({ status: 422, body: { ok: false } });

    const after = await lobby(api);
    expect(after).toMatchObject({ active: [], resultRunId: 1 });
    expect(after.finishedRuns).toMatchObject([
      { id: 1, name: runName(42n), status: 'failed', completed_objectives: 0 },
    ]);
    const result = await api.handle('GET', '/run/1/result');
    expect(result).toMatchObject({
      status: 200,
      body: { id: 1, status: 'failed', fail_reason: 'abandoned', score: 0, current_tick: 0 },
    });

    expect((await api.handle('POST', '/run/new', {})).status).toBe(200);
    expect(await lobby(api)).toMatchObject({ active: [{ id: 2 }], finishedRuns: [{ id: 1 }], resultRunId: null });
    expect((await api.handle('GET', '/run/1/result')).status).toBe(200);
    expect((await api.handle('GET', '/run/99/result')).status).toBe(404);
  });
});
