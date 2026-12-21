import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

interface Slot {
  key: string;
  state: string;
  personell_id: number | null;
  dismissed_this_tick?: boolean;
  advisor: { id: number } | null;
}

describe('advisor dismissed in this Sol', () => {
  it('marks the empty slot so the screen can grey out the hire button beforehand', async () => {
    const run = {
      id: 1,
      state: newRun(1n),
      name: 'T',
      startedAt: 'x',
      endedAt: null,
      lastSolDeltas: null,
      nexusReadUpTo: 0,
    };
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'x' }, routes);
    const engineer = async () =>
      ((await api.handle('GET', '/advisors')).body as { slots: Slot[] }).slots.find(
        (s) => s.key === 'engineer',
      ) as Slot;

    const empty = await engineer();
    expect(empty.state).toBe('empty');
    expect(empty.dismissed_this_tick).toBe(false);

    await api.handle('POST', '/advisors/hire', { personell_id: empty.personell_id });
    const hired = await engineer();
    expect(hired.advisor).not.toBeNull();
    await api.handle('DELETE', `/advisors/${String(hired.advisor?.id)}`);

    const fired = await engineer();
    expect(fired.state).toBe('empty');
    expect(fired.dismissed_this_tick).toBe(true);

    await api.handle('POST', '/sol/next');
    expect((await engineer()).dismissed_this_tick).toBe(false);
  });
});
