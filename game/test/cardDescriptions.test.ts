import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

// A card shows the same factual text wherever it opens; the narrative text belongs to the data archive.
const api = () => {
  const session = {
    run: { id: 1, state: newRun(501n), name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  return createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (key: string) => `⟦${key}⟧`,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
};

it('techtree cards use the factual text, the archive the narrative one', async () => {
  const text = JSON.stringify((await api().handle('GET', '/techtree', null)).body);
  expect(text).toContain('⟦buildings.harvester_desc⟧');
  expect(text).not.toContain('desc_techs_harvester');
  const archive = JSON.stringify((await api().handle('GET', '/nexus-db', null)).body);
  expect(archive).toContain('⟦techtree.desc_techs_harvester⟧');
  expect(archive).not.toContain('⟦buildings.harvester_desc⟧');
});

type Item = {
  key: string;
  workplaces?: number;
  tier_label?: string | null;
  effects_current_level?: unknown;
  unlocks_next_level?: unknown;
  description: string;
};

it('a building card gets the same facts from the colony and from the techtree', async () => {
  const tree = (await api().handle('GET', '/techtree', null)).body as { phases: { items: Item[] }[] };
  const fromTree = tree.phases.flatMap((p) => p.items).find((i) => i.key === 'building_harvester');
  const colony = (await api().handle('GET', '/colony', null)).body as {
    buildings: (Item & { building_key: string })[];
  };
  const fromColony = colony.buildings.find((b) => b.building_key === 'building_harvester');
  expect(fromTree && fromColony).toBeTruthy();
  for (const field of [
    'workplaces',
    'tier_label',
    'effects_current_level',
    'unlocks_next_level',
    'description',
  ] as const) {
    expect(fromTree?.[field], field).toEqual(fromColony?.[field]);
  }
});

it('a ship in the hangar carries the same factual text and requirement as its techtree card', async () => {
  const state = newRun(501n);
  const hangar = {
    buildingId: 44,
    instanceId: 1,
    level: 3,
    statusPoints: 20,
    apSpent: 0,
    tileX: null,
    tileY: null,
    pendingUntilTick: null,
    placedAtTick: 0,
    outageUntilTick: null,
    apCapTick: null,
    apCapSpent: 0,
  };
  state.buildings.push(hangar);
  state.ships.push({
    id: 1,
    shipId: 37,
    bay: 1,
    state: 'docked',
    statusPoints: 14,
    apSpent: 0,
    deliverAtTick: null,
    pendingUntilTick: null,
  });
  state.nextShipId = 2;
  const session = {
    run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  const local = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (k: string) => `⟦${k}⟧`,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  const body = (await local.handle('GET', '/hangar', null)).body as {
    slots: { ship: { description: string; required_list: string[] } | null }[];
  };
  const ship = body.slots.find((s) => s.ship)?.ship;
  expect(ship?.description).toBe('⟦ships.corvette_desc⟧');
  expect(ship?.required_list).toHaveLength(1);
});
