// Where the techtree screen puts the nodes (owner 2026-12-20: no holes, the Harvester starts in T0).
import { expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore } from '../src/api/session.ts';
import reference from '../src/data/reference.json' with { type: 'json' };

interface Item {
  key: string;
  row: number;
  col: number;
}

it('lays the tree out compactly with the Harvester next to the command centre', async () => {
  const api = createLocalApi(
    { store: memorySessionStore(), texts: {}, newSeed: () => 1, today: () => 'today' },
    routes,
  );
  await api.handle('POST', '/run/new', {});
  const body = (await api.handle('GET', '/techtree')).body as {
    phases: Record<string, { items: Item[] }>;
    edges: { to: string }[];
  };
  const cells = (band: number) =>
    Object.fromEntries((body.phases[band]?.items ?? []).map((i) => [i.key, [i.row, i.col]]));
  const rows = (band: number) => new Set((body.phases[band]?.items ?? []).map((i) => i.row)).size;

  expect(cells(0)).toEqual({ building_commandCenter: [0, 2], building_harvester: [0, 1] });
  // Available from Sol 1, so no command centre requirement either (owner 2026-12-20).
  expect(reference.buildings.find((b) => b.id === 27)).toMatchObject({ phase: 0, required_building_id: null });
  expect(body.edges.filter((e) => e.to === 'building-27')).toEqual([]);
  expect([rows(1), rows(2)]).toEqual([2, 3]);
  expect(cells(2).ship_drone).toEqual([3, 3]);

  const all = Object.entries(body.phases).flatMap(([band, p]) =>
    p.items.map((i) => `${band}:${String(i.row)}:${String(i.col)}`),
  );
  expect(new Set(all).size).toBe(all.length);
});
