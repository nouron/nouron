import { describe, expect, it } from 'vitest';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave } from '../src/state.ts';
import golden from './golden/new-run.json' with { type: 'json' };
import { useOldMap } from './golden.ts';

useOldMap();

const byPosition = (a: { ring: number; q: number; r: number }, b: { ring: number; q: number; r: number }) =>
  a.ring - b.ring || a.q - b.q || a.r - b.r;

describe('Sol-1 state parity with PHP', () => {
  it.each(golden)('seed $seed', (php) => {
    const state = parseSave(newRun(BigInt(php.seed)));

    expect(state.tick).toBe(php.run.tick);
    expect(state.run).toEqual({
      status: php.run.status,
      phase: php.run.phase,
      nexusDebt: php.run.nexusDebt,
      phase2StartTick: null,
      failReason: null,
      objectives: [],
      score: null,
    });
    expect(state.resources).toEqual({
      credits: php.credits,
      supply: php.supply,
      regolith: php.resources['3'],
      compounds: php.resources['4'],
      organics: php.resources['5'],
      trust: php.resources['12'],
    });
    expect(state.buildings).toEqual(
      php.buildings.map((b) => ({
        buildingId: b.building_id,
        instanceId: b.instance_id,
        level: b.level,
        statusPoints: b.status_points,
        apSpent: b.ap_spend,
        outageUntilTick: null,
        tileX: b.tile_x,
        tileY: b.tile_y,
        pendingUntilTick: null,
        placedAtTick: null,
        apCapTick: null,
        apCapSpent: 0,
      })),
    );
    expect([...state.tiles].sort(byPosition)).toEqual(
      php.tiles.map((t) => ({
        q: t.q,
        r: t.r,
        ring: t.ring,
        tileType: t.tile_type,
        eventType: t.event_type,
        isColonyZone: t.is_colony_zone === 1,
        isScenery: false,
        isExplored: t.is_explored === 1,
        isDeepScanned: t.is_deep_scanned === 1,
        resourceAmount: t.resource_amount,
        resourceMax: t.resource_max,
      })),
    );
    expect(state.events.map((e) => e.event)).toEqual(php.events);
  });
});
