import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import type { GameEvent } from '../src/events.ts';
import { apTotal } from '../src/rules/ap.ts';
import { encounters, pendingStorm, secure } from '../src/rules/encounters.ts';
import { COMMAND_CENTER, HARVESTER, HOUSING, INFIRMARY } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

const rules = config.game.encounter;
const refusal = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};
/** A colony in Sol 10 with a storm warned one Sol ago. */
const warned = () => {
  const state = newRun(7n);
  state.tick = 10;
  state.events.push({ tick: 9, event: 'encounter.storm_warning', area: 'encounter' });
  for (const b of state.buildings) b.level = Math.max(1, b.level);
  return state;
};
const building = (state: GameState, id: number) => {
  const b = state.buildings.find((x) => x.buildingId === id);
  if (!b) throw new Error(`no building ${id}`);
  return b;
};

describe('storm warning', () => {
  it('is pending for warning_sols Sols after the warning and not before or after', () => {
    const state = warned();
    expect(pendingStorm(state)).toEqual({ warningTick: 9 });
    state.tick = 9 + rules.storm.warning_sols;
    expect(pendingStorm(state)).toBeNull();
    state.tick = 8;
    expect(pendingStorm(state)).toBeNull();
  });
});

describe('securing a building', () => {
  it('costs AP, is remembered once per storm, and stays inside the daily cap', () => {
    const state = warned();
    secure(state, COMMAND_CENTER, 1);
    expect(state.apUsed.amount).toBe(rules.secure.ap_per_building);
    expect(state.secured).toEqual([{ tick: 10, warningTick: 9, buildingId: COMMAND_CENTER, instanceId: 1 }]);
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.building_secured',
      params: { building_id: COMMAND_CENTER, instance_id: 1 },
    });
    expect(
      refusal(() => {
        secure(state, COMMAND_CENTER, 1);
      }),
    ).toBe('already_secured');
    for (let i = 0; i < rules.secure.cap_per_sol; i++)
      state.secured.push({ tick: 10, warningTick: 9, buildingId: 99, instanceId: i });
    expect(
      refusal(() => {
        secure(state, HOUSING, 1);
      }),
    ).toBe('secure_cap');
  });

  it('refuses without a storm, for the field harvester and when the AP are gone', () => {
    const state = warned();
    expect(
      refusal(() => {
        secure(state, HARVESTER, 1);
      }),
    ).toBe('not_secure_target');
    state.apUsed = { tick: 10, amount: 999 };
    expect(
      refusal(() => {
        secure(state, HOUSING, 1);
      }),
    ).toBe('ap_limit');
    state.events = [];
    expect(
      refusal(() => {
        secure(state, HOUSING, 1);
      }),
    ).toBe('no_storm_front');
  });
});

describe('storm impact', () => {
  const impact = (state: GameState) => {
    state.tick = 9 + rules.storm.warning_sols;
    encounters(state);
  };

  it('a secured, healthy building holds and the colony is told so', () => {
    const state = warned();
    for (const b of state.buildings) b.statusPoints = 20;
    state.secured = state.buildings.map((b) => ({
      tick: 10,
      warningTick: 9,
      buildingId: b.buildingId,
      instanceId: b.instanceId,
    }));
    impact(state);
    expect(state.buildings.filter((b) => b.buildingId !== HARVESTER).every((b) => b.statusPoints === 20)).toBe(true);
    expect(state.trustEvents.at(-1)?.type).toBe('encounter_won');
    expect(state.events.at(-1)).toMatchObject({
      event: 'encounter.storm_resolved',
      params: { counts: { beschaedigt: 0, kritisch: 0 } },
    });
  });

  it('an unsecured building takes a harder tier and costs trust', () => {
    const state = warned();
    for (const b of state.buildings) b.statusPoints = 20;
    impact(state);
    expect(building(state, HOUSING).statusPoints).toBeLessThan(20);
    expect(state.trustEvents.at(-1)?.type).not.toBe('encounter_won');
    expect(building(state, HARVESTER).statusPoints).toBe(20);
  });

  it('a worn unsecured building loses a level', () => {
    const state = warned();
    const house = building(state, HOUSING);
    house.level = 2;
    house.statusPoints = 0;
    impact(state);
    expect(house.level).toBe(1);
    expect(state.trustEvents.at(-1)?.type).toBe('colony_threatened');
  });

  it('a storm breaks a building on level 1, and only once', () => {
    const state = warned();
    const house = building(state, HOUSING);
    Object.assign(house, { level: 1, statusPoints: 1 });
    impact(state);
    expect(house).toMatchObject({ level: 1, statusPoints: 0 });
    const broken = () =>
      state.events.filter((e) => e.event === 'colony.building_broken' && e.params.building_id === HOUSING).length;
    expect(broken()).toBe(1);
    impact(state);
    expect(broken()).toBe(1);
  });
});

describe('rolled dangers', () => {
  const forced = (fn: () => void) => {
    const saved = structuredClone({
      storm: rules.storm,
      plague: rules.plague,
      instability: rules.instability,
      cooldown: rules.cooldown_sols,
    });
    try {
      fn();
    } finally {
      Object.assign(rules.storm, saved.storm);
      Object.assign(rules.plague, saved.plague);
      Object.assign(rules.instability, saved.instability);
      rules.cooldown_sols = saved.cooldown;
    }
  };

  it('a sure roll warns of a storm, once, and not again while one is pending', () => {
    forced(() => {
      rules.storm.base_chance = 1;
      rules.storm.chance_cap = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      encounters(state);
      expect(state.events.at(-1)?.event).toBe('encounter.storm_warning');
      const count = state.events.length;
      state.tick = 41;
      encounters(state);
      expect(state.events.filter((e) => e.event === 'encounter.storm_warning')).toHaveLength(1);
      expect(state.events.length).toBeGreaterThanOrEqual(count);
    });
  });

  it('nothing new happens inside the cooldown after a danger', () => {
    forced(() => {
      rules.storm.base_chance = 1;
      rules.storm.chance_cap = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      state.events.push({ tick: 39, event: 'encounter.plague_triggered', area: 'encounter' } as GameEvent);
      encounters(state);
      expect(state.events.filter((e) => e.event === 'encounter.storm_warning')).toEqual([]);
    });
  });

  it('hunger can start a plague that cuts AP for a while and counts against trust', () => {
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.plague.chance_per_sol_when_emergent = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      state.hunger.streak = 3;
      encounters(state);
      expect(state.plague).toEqual({
        untilTick: 40 + rules.plague.debuff_sols - 1,
        apReduction: rules.plague.ap_reduction,
      });
      expect(state.events.at(-1)).toMatchObject({ event: 'encounter.plague_triggered', params: { reason: 'hunger' } });
      expect(state.trustEvents.at(-1)?.type).toBe('colony_threatened');
    });
  });

  it('a plague can hit any colony, but hunger and riots make it far more likely and an infirmary less', () => {
    const hits = (prepare: (state: GameState) => void) => {
      const reasons: unknown[] = [];
      for (let seed = 1; seed <= 3000; seed++) {
        const state = newRun(BigInt(seed));
        state.tick = 40;
        state.run.phase = 2;
        prepare(state);
        encounters(state);
        for (const e of state.events) if (e.event === 'encounter.plague_triggered') reasons.push(e.params.reason);
      }
      return reasons;
    };
    const healthy = hits(() => {});
    expect(new Set(healthy)).toEqual(new Set(['chance']));
    const hungry = hits((s) => (s.hunger.streak = 3));
    expect(new Set(hungry)).toEqual(new Set(['hunger']));
    expect(hungry.length).toBeGreaterThan(4 * healthy.length);
    expect(new Set(hits((s) => (s.resources.trust = 5)))).toEqual(new Set(['trust']));
    const cared = hits((s) => {
      const [first] = s.buildings;
      if (first) s.buildings.push({ ...first, buildingId: INFIRMARY, instanceId: 1, level: 3, statusPoints: 20 });
    });
    expect(cared.length).toBeLessThan(healthy.length);
  });

  it('a plague takes AP for exactly debuff_sols Sols, the one it breaks out on included', () => {
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.plague.chance_per_sol_when_emergent = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      state.hunger.streak = 3;
      const healthy = apTotal(state);
      encounters(state);
      const sick = Array.from({ length: 20 }, (_, i) => apTotal({ ...state, tick: 40 + i }) < healthy);
      expect(sick.filter(Boolean)).toHaveLength(rules.plague.debuff_sols);
      expect(sick[0]).toBe(true);
    });
  });

  it('a working infirmary makes a plague milder and each level makes it shorter', () => {
    const infirmary = config.buildings.infirmary;
    const saved = { ...infirmary };
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.plague.chance_per_sol_when_emergent = 1;
      rules.plague.ap_reduction = 2;
      Object.assign(infirmary, {
        plague_ap_mitigation: 1,
        plague_sols_shorter_per_level: 1,
        plague_risk_reduction_pct_per_level: 0,
      });
      const wave = (level: number, statusPoints = 20) => {
        const state = newRun(7n);
        state.tick = 40;
        state.run.phase = 2;
        state.hunger.streak = 3;
        const [first] = state.buildings;
        if (first && level > 0)
          state.buildings.push({ ...first, buildingId: INFIRMARY, instanceId: 1, level, statusPoints });
        encounters(state);
        return [state.plague?.apReduction, (state.plague?.untilTick ?? 0) - 39];
      };
      const sols = rules.plague.debuff_sols;
      expect(wave(0)).toEqual([2, sols]);
      expect(wave(1)).toEqual([1, sols - 1]);
      expect(wave(3)).toEqual([1, sols - 3]);
      expect(wave(1, 0)).toEqual([2, sols]);
      infirmary.plague_sols_shorter_per_level = 9;
      expect(wave(1)).toEqual([1, 1]);
    });
    Object.assign(infirmary, saved);
  });

  it("Deva's drill buffer softens the plague once and is used up", () => {
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.plague.chance_per_sol_when_emergent = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      state.hunger.streak = 3;
      state.cantina.drillBufferActive = true;
      encounters(state);
      expect(state.plague).toEqual({ untilTick: 40 + rules.plague.debuff_sols - 2, apReduction: 0 });
      expect(state.cantina.drillBufferActive).toBe(false);
    });
  });

  it('a working harvester can go into a geological outage, lasting several Sols', () => {
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.instability.base_chance = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      const harvester = building(state, HARVESTER);
      harvester.level = 1;
      harvester.placedAtTick = 10;
      encounters(state);
      expect(harvester.outageUntilTick).toBe(40 + 3);
      expect(state.events.at(-1)?.event).toBe('encounter.instability_triggered');
    });
  });

  it('an instability is chance: neither the site nor geology changes the risk', () => {
    const struck = (placedAtTick: number, geology: number) => {
      const seeds: number[] = [];
      for (let seed = 1; seed <= 1500; seed++) {
        const state = newRun(BigInt(seed));
        state.tick = 40;
        state.run.phase = 2;
        Object.assign(building(state, HARVESTER), { level: 1, placedAtTick });
        state.knowledge.push({ researchId: config.knowledge.geology.id, level: geology, apSpent: 0, statusPoints: 0 });
        encounters(state);
        if (state.events.some((e) => e.event === 'encounter.instability_triggered')) seeds.push(seed);
      }
      return seeds;
    };
    const fresh = struck(39, 0);
    expect(fresh.length).toBeGreaterThan(0);
    expect(struck(1, 0)).toEqual(fresh);
    expect(struck(39, 5)).toEqual(fresh);
  });

  it("Deva's drill buffer halves a geological outage and is used up", () => {
    forced(() => {
      rules.storm.base_chance = 0;
      rules.storm.chance_cap = 0;
      rules.instability.base_chance = 1;
      const state = newRun(7n);
      state.tick = 40;
      state.run.phase = 2;
      const harvester = building(state, HARVESTER);
      harvester.level = 1;
      harvester.placedAtTick = 10;
      state.cantina.drillBufferActive = true;
      encounters(state);
      // outage of 3 Sols, halved and rounded up
      expect(harvester.outageUntilTick).toBe(40 + 2);
      expect(state.events.at(-1)?.params).toMatchObject({ outage_sols: 2 });
      expect(state.cantina.drillBufferActive).toBe(false);
    });
  });
});
