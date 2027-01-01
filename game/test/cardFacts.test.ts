// What the turning cards say at a glance (UI review 2027-01-01): yield, price, condition and salvage.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { placementCost } from '../src/rules/economy.ts';
import { HANGAR, HARVESTER } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

type Json = Record<string, unknown>;

async function get(state: GameState, path: string): Promise<Json> {
  const run = { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const api = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify({ run, profile: emptyProfile() })),
      texts: {},
      translate: (key: string) => key,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  return (await api.handle('GET', path, null)).body as Json;
}

/** A new run whose harvester stands on a deposit. */
function mining(): GameState {
  const state = newRun(7n);
  const deposit = state.tiles.find((x) => x.tileType.startsWith('regolith_') && x.isExplored);
  const harvester = state.buildings.find((b) => b.buildingId === HARVESTER);
  if (!deposit || !harvester) throw new Error('no deposit');
  Object.assign(harvester, { tileX: deposit.q, tileY: deposit.r });
  return state;
}

describe('the cards', () => {
  it('say what the harvester brings each Sol, the same number as the header', async () => {
    const state = mining();
    const tiles = (await get(state, '/colony'))['tiles'] as Json[];
    const worked = tiles.filter((x) => x['regolith_per_sol'] !== undefined);
    const flow = ((await get(state, '/shell'))['resource_flow'] as { regolith: { net: number } }).regolith.net;
    expect(flow).toBeGreaterThan(0);
    expect(worked.map((x) => x['regolith_per_sol'])).toEqual([flow]);
  });

  it('name the price of a building that is not there yet', async () => {
    const phases = (await get(newRun(7n), '/techtree'))['phases'] as { items: Json[] }[];
    const agrardome = phases.flatMap((p) => p.items).find((x) => x['key'] === 'building_bioFacility');
    const cost = placementCost(Number(agrardome?.['id']));
    expect(cost.regolith).toBeGreaterThan(0);
    expect(agrardome?.['placement_cost']).toEqual(cost);
  });

  it('name the price of a promotion', async () => {
    const state = newRun(7n);
    hire(state, config.advisors.engineer.id, 1);
    const of = async () =>
      ((await get(state, '/advisors'))['slots'] as { advisor: Json }[])[0]?.advisor['promotion_cost'];
    expect(await of()).toBe(config.game.advisor.promotion_costs[2]);
    for (const a of state.advisors) a.rank = 3;
    expect(await of()).toBeNull();
  });

  it('keep the missions of a ship apart from how it salvages', async () => {
    const phases = (await get(newRun(7n), '/techtree'))['phases'] as { items: Json[] }[];
    const drone = phases.flatMap((p) => p.items).find((x) => x['key'] === 'ship_drone');
    expect(drone?.['salvage']).toBe('techtree.gain_find_load');
    expect(drone?.['unlocks_now']).not.toContain(drone?.['salvage']);
  });

  it('colour the condition of ships by the same thresholds as buildings', async () => {
    const state = newRun(7n);
    build(state, HANGAR, 1);
    expect(await get(state, '/hangar')).toMatchObject({
      damagedThresholdPct: config.game.encounter.damaged_threshold_pct,
      criticalThresholdPct: config.game.encounter.critical_threshold_pct,
    });
  });
});
