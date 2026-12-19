import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { logRoutes } from '../src/api/log.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

// The parity tests ignore `id` (a database column); the pages key their lists by it, so it must be there and unique.
describe('comm log entries', () => {
  it.each(['log', 'nexus'])('carry a unique id (%s tab)', async (tab) => {
    const state = newRun(1n);
    const event = { tick: 1, params: {} };
    state.events.push(
      { ...event, area: 'colony', event: 'colony.tile_explored' },
      { ...event, area: 'colony', event: 'colony.renamed' },
      { ...event, area: 'nexus', event: 'run.nexus_warning_sol30' },
      { ...event, area: 'nexus', event: 'run.phase1_complete' },
    );
    const run = { id: 1, state, name: 'T', startedAt: '', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => '' }, logRoutes);
    const { entries } = (await api.handle('GET', `/comm-log?tab=${tab}`)).body as { entries: { id?: number }[] };
    expect(entries.length).toBeGreaterThan(1);
    expect(entries.every((e) => typeof e.id === 'number')).toBe(true);
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });
});
