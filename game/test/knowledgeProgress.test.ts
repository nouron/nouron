import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';
import { build } from './stateHelpers.ts';

type Item = { id: number; type: string; status: string; rough_progress: number | null; ap_spend: number };
const SCIENCELAB = 31;

// The knowledge card draws the steps of a level from rough_progress, with a lab as well as without one.
it.each([
  ['with a lab', 1],
  ['without a lab', 0],
])('the knowledge card and the invest answer carry the rough progress step %s', async (_name, lab) => {
  const state = newRun(501n);
  if (lab) build(state, SCIENCELAB, lab);
  const local = createLocalApi(
    {
      store: memorySessionStore(
        JSON.stringify({
          run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
          profile: emptyProfile(),
        }),
      ),
      texts: {},
      translate: (key: string) => key,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  const card = async (id?: number): Promise<Item> => {
    const { phases } = (await local.handle('GET', '/techtree', null)).body as { phases: { items: Item[] }[] };
    return phases
      .flatMap((p) => p.items)
      .find((i) => i.type === 'research' && (id === undefined ? i.status !== 'locked' : i.id === id)) as Item;
  };
  const before = await card();
  expect(before.rough_progress).toBeNull();
  const answer = await local.handle('POST', `/techtree/research/${String(before.id)}/order`, { order: 'add', ap: 1 });
  expect((answer.body as { tech: Item }).tech.rough_progress).toBe(1);
  const after = await card(before.id);
  expect(after.rough_progress).toBe(1);
  expect(after.ap_spend).toBe(lab ? 1 : 0); // the exact number stays with the lab
});
