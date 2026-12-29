import { describe, expect, it } from 'vitest';
import { emptyProfile, parseSession } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { COMMAND_CENTER } from '../src/rules/ids.ts';
import { colonyZone } from '../src/rules/map.ts';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave } from '../src/state.ts';

describe('state of a new run (Sol 0)', () => {
  it.each([1n, 7n, 42n])('seed %s starts with the fixed stock and buildings', (seed) => {
    const state = parseSave(newRun(seed));
    expect(state.tick).toBe(0);
    expect(state.run).toMatchObject({ status: 'active', phase: 1, nexusDebt: 3000, objectives: [], score: null });
    expect(state.resources).toEqual({
      credits: 3000,
      supply: 18,
      regolith: 300,
      compounds: 0,
      organics: 10,
      trust: 50,
    });
    expect(state.buildings).toHaveLength(3);
    expect(state.buildings.every((b) => b.level === 1 && b.statusPoints === 16 && b.apSpent === 0)).toBe(true);
    expect(state.buildings.find((b) => b.buildingId === COMMAND_CENTER)?.tileX).toBeNull();
    expect(state.events.map((e) => e.event)).toEqual(['onboarding.nexus_briefing']);
    expect(state.advisors).toEqual([]);
  });

  it('puts the same map on the same seed and another on another', () => {
    expect(newRun(7n).tiles).toEqual(newRun(7n).tiles);
    expect(newRun(7n).tiles).not.toEqual(newRun(8n).tiles);
  });

  it('opens the colony zone and the neighbours of the start only', () => {
    const state = newRun(7n);
    const zone = state.tiles.filter((t) => t.isColonyZone);
    expect(zone).toHaveLength(7);
    expect(zone.every((t) => t.isExplored)).toBe(true);
    expect(state.tiles.filter((t) => t.ring >= 3 && !t.isScenery).every((t) => !t.isColonyZone)).toBe(true);
  });
});

describe('hazard zones', () => {
  it('take at most two building sites from the fully grown colony zone, and none from the start zone', () => {
    const { colony_zone_expansion: steps, colony } = config.game;
    const counts = Array.from({ length: 300 }, (_, i) => {
      const { tiles } = newRun(BigInt(i));
      const inZone = (level: number) => {
        const zone = colonyZone(tiles, level);
        return tiles.filter((t) => t.tileType === 'terrain_hazard' && zone.has(`${t.q},${t.r}`)).length;
      };
      expect(inZone(1)).toBe(0);
      return inZone(steps.length);
    });
    expect(Math.max(...counts)).toBe(colony.zone_hazards_max);
    expect(colony.zone_hazards_max).toBe(2);
  });
});

it('a save from before the zone opened by itself gets its zone tiles explored', () => {
  const old = structuredClone(newRun(1n));
  for (const t of old.tiles) if (t.isColonyZone) t.isExplored = false;
  const session = {
    run: { id: 1, state: old, name: '', startedAt: null, endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  for (const state of [parseSave(old), parseSession(JSON.stringify(session)).run?.state]) {
    const tiles = state?.tiles ?? [];
    expect(tiles.filter((t) => t.isColonyZone).every((t) => t.isExplored)).toBe(true);
    expect(tiles.some((t) => !t.isExplored)).toBe(true);
  }
});
