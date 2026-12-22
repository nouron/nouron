// The save files for manual testing (bot/scenario.ts). near-deadline is not here: it plays a whole run.
import { expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';

async function load(save: string) {
  const store = memorySessionStore();
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);
  expect((await api.handle('PUT', '/save', { save })).status).toBe(200);
  const run = async () => {
    const { run } = parseSession(await store.load());
    if (!run) throw new Error('no run');
    return run;
  };
  const screens = async () => {
    for (const path of ['/shell', '/colony', '/advisors', '/techtree', '/command-center']) {
      expect((await api.handle('GET', path)).status, path).toBe(200);
    }
  };
  const nextSol = async () => {
    expect((await api.handle('POST', '/sol/next')).status).toBe(200);
    return (await run()).state;
  };
  return { run, screens, nextSol };
}

it('fresh: a started run at Sol 1', async () => {
  const game = await load(await scenario('fresh'));
  expect((await game.run()).startedAt).not.toBeNull();
  expect((await game.run()).state.tick).toBe(0);
  await game.screens();
});

it('pre-phase2: the next Sol starts phase 2', async () => {
  const game = await load(await scenario('pre-phase2'));
  expect((await game.run()).state.run.phase).toBe(1);
  expect((await game.nextSol()).run.phase).toBe(2);
});

it.each(['labor', 'hangar', 'cantina'] as const)('phase2 (%s): three cards, the run goes on', async (opening) => {
  const game = await load(await scenario('phase2', { opening }));
  const { state } = await game.run();
  expect(state.run).toMatchObject({ phase: 2, status: 'active' });
  expect(state.run.objectives).toHaveLength(3);
  await game.screens();
});

it('near-fail-trust: the colony is hungry and in the riot band, not yet lost', async () => {
  const game = await load(await scenario('near-fail-trust'));
  const state = await game.nextSol();
  expect(state.run.status).toBe('active');
  expect(state.resources.trust).toBeLessThan(15);
});

it('objectives-done: the next Sol wins the run', async () => {
  const game = await load(await scenario('objectives-done'));
  expect((await game.run()).state.run.status).toBe('active');
  expect((await game.nextSol()).run.status).toBe('completed');
});

it('refuses an unknown name', async () => {
  await expect(scenario('nope')).rejects.toThrow('unknown scenario');
});
