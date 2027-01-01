// The Sol in the header is tick + 1 (the first one is Sol 1). Every other place has to count the same way.
import { expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import type { GameEvent } from '../src/events.ts';
import type { GameState } from '../src/state.ts';

async function load(change: (state: GameState) => void) {
  const session = parseSession(await scenario('fresh'));
  if (!session.run) throw new Error('no run');
  change(session.run.state);
  const api = createLocalApi(
    { store: memorySessionStore(JSON.stringify(session)), texts: de, newSeed: () => 1, today: () => 't' },
    routes,
  );
  return async (path: string) => (await api.handle('GET', path)).body as Record<string, unknown>;
}
type Entry = { sol: number; segments: { value?: unknown; label?: string }[] };
const say = (e?: Entry) => JSON.stringify(e?.segments);

it('logs an action under the Sol the header shows, and a moved harvester as moved', async () => {
  const get = await load((state) => {
    const event = (name: string, params: object) =>
      state.events.push({ tick: state.tick, event: name, area: 'colony', params } as unknown as GameEvent);
    event('colony.building_placed', { building_id: 41, instance_id: 1 });
    event('colony.building_placed', { building_id: 27, instance_id: 1 });
    event('colony.nexus_import_requested', { resource_id: 3, amount: 5, cost: 10, arrives: state.tick + 2 });
  });
  const sol = (await get('/shell')).current_sol as number;
  expect(sol).toBe(1);
  const entries = (await get('/comm-log')).entries as Entry[];
  expect(entries.map((e) => e.sol)).toEqual([sol, sol, sol]);
  expect(say(entries[0])).toContain(`Sol ${String(sol + 2)}`);
  expect(say(entries[1])).toContain(de.comm_log.seg_moved);
  expect(say(entries[2])).toContain(de.comm_log.seg_placed);
});

it('never names a Sol after the last one', async () => {
  const get = await load((state) => {
    state.tick = 100;
    state.events.push({
      tick: 100,
      event: 'colony.nexus_repayment',
      area: 'colony',
      params: { amount: 1 },
    } as unknown as GameEvent);
  });
  expect(((await get('/comm-log')).entries as Entry[])[0]?.sol).toBe(100);
});
