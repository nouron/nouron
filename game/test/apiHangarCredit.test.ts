// A ship on Nexus credit falls due with the next rate while the repayment task runs; the hangar says so.
import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';

it('tells the hangar whether credit falls due with the next rate', async () => {
  const store = memorySessionStore();
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'today' }, routes);
  await api.handle('POST', '/run/new', {});
  const due = async () =>
    ((await api.handle('GET', '/hangar')).body as { creditDueWithRate: boolean }).creditDueWithRate;
  expect(await due()).toBe(false);

  const session = parseSession(await store.load());
  if (!session.run) throw new Error('no run');
  session.run.state.run.objectives = [
    { taskKey: 'task_nexus_repayment', target: 8, current: 0, streak: 0, best: 0, completedAt: null },
  ];
  await store.save(JSON.stringify(session));
  expect(await due()).toBe(true);
});
