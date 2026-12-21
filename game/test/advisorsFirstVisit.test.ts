import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

const api = (dismissed: string[]) => {
  const session = {
    run: { id: 1, state: newRun(501n), name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: { ...emptyProfile(), dismissed },
  };
  return createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (k: string) => k,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
};

it('the advisor screen explains itself on the first visit only', async () => {
  const first = (await api([]).handle('GET', '/advisors', null)).body as { first_visit: boolean };
  expect(first.first_visit).toBe(true);
  const later = (await api(['visit_advisors']).handle('GET', '/advisors', null)).body as { first_visit: boolean };
  expect(later.first_visit).toBe(false);
});
