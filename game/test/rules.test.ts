// Rules no recording against the PHP game ever reaches. Expected values come from the PHP rule tests
// and the config, so these stay meaningful once PHP is gone.
import { describe, expect, it } from 'vitest';
import config from '../src/data/config.json' with { type: 'json' };
import { act, type Action } from '../src/rules/actions.ts';
import { hintList } from '../src/rules/hints.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, SCIENCELAB } from '../src/rules/ids.ts';
import { investBonus } from '../src/rules/knowledge.ts';
import { newRun } from '../src/rules/newRun.ts';
import { updateObjectives } from '../src/rules/objectives.ts';
import { advanceRun } from '../src/rules/run.ts';
import type { GameState } from '../src/state.ts';

function building(state: GameState, buildingId: number, level: number): void {
  const template = state.buildings[0];
  if (!template) throw new Error('no start buildings');
  const existing = state.buildings.find((b) => b.buildingId === buildingId);
  if (existing) existing.level = level;
  else state.buildings.push({ ...template, buildingId, level, tileX: 1, tileY: 0 });
}

function refused(state: GameState, move: Action): string {
  const result = act(state, move);
  return result.ok ? 'accepted' : result.error;
}

const objective = (taskKey: string, target: number) => ({
  taskKey,
  target,
  current: 0,
  streak: 0,
  best: 0,
  completedAt: null,
});

describe('phase 2 objectives', () => {
  it('counts the ranks of all advisors for the senior advisors task', () => {
    const state = newRun(1n);
    state.advisors = [3, 2].map((rank, i) => ({ personellId: 35 + i, rank, activeTicks: 0, lockedUntilTick: null }));
    state.run.objectives = [objective('task_senior_advisors', 5)];
    updateObjectives(state);
    expect(state.run.objectives[0]).toMatchObject({ current: 5, completedAt: state.tick });
  });

  it('counts Sols in a row with a full credit reserve and starts again after a gap', () => {
    const state = newRun(1n);
    state.run.objectives = [objective('task_credit_reserve', 3)];
    const sol = (credits: number) => {
      state.resources.credits = credits;
      updateObjectives(state);
      return state.run.objectives[0]?.current;
    };
    const full = config.game.run.tasks.task_credit_reserve.threshold;
    expect([sol(full), sol(full), sol(full - 1), sol(full)]).toEqual([1, 2, 0, 1]);
  });
});

describe('run end', () => {
  function phase2(tick: number): GameState {
    const state = newRun(1n);
    state.tick = tick;
    Object.assign(state.run, {
      phase: 2,
      phase2StartTick: 20,
      nexusDebt: config.game.run.nexus_debt_fail_threshold + 1,
    });
    state.resources.trust = 50;
    return state;
  }

  it('lets the debt beat a victory only from 55 Sols into phase 2 on', () => {
    const won = (tick: number) => {
      const state = phase2(tick);
      state.run.objectives = [objective('a', 1), objective('b', 1)].map((o) => ({ ...o, completedAt: 30 }));
      advanceRun(state);
      return state.run.status;
    };
    expect(won(74)).toBe('completed');
    expect(won(75)).toBe('failed');
  });

  it('warns once while trust is critical but not yet lost', () => {
    const state = newRun(1n);
    state.resources.trust = config.game.run.trust_fail_threshold + 1;
    advanceRun(state);
    state.tick += 1;
    advanceRun(state);
    expect(state.events.filter((e) => e.event === 'run.nexus_trust_critical')).toHaveLength(1);
  });
});

describe('knowledge bonus AP', () => {
  const geology = config.knowledge.geology.id;
  const costs = config.knowledge.geology.levelup_costs;

  function labAt(commandCenter: number): GameState {
    const state = newRun(1n);
    building(state, COMMAND_CENTER, commandCenter);
    building(state, SCIENCELAB, 1);
    return state;
  }

  it('carries what a bar holds beyond its threshold into the next level', () => {
    const state = labAt(5);
    state.knowledge = [{ researchId: geology, level: 0, apSpent: costs['1'] + 3, statusPoints: 20 }];
    const result = investBonus(state, geology, 1);
    expect(result.level).toBe(1);
    expect(state.knowledge[0]).toMatchObject({ level: 1, apSpent: 4 });
  });

  it('forfeits the rest once the command centre gate stops it', () => {
    const state = labAt(1);
    const gates = config.game.knowledge_cc_level_cap;
    const gated = Number(Object.keys(gates)[0]); // first level with a command centre gate
    state.knowledge = [{ researchId: geology, level: gated - 2, apSpent: 0, statusPoints: 20 }];
    const result = investBonus(state, geology, 100);
    expect(result).toMatchObject({ level: gated - 1, block_reason: 'knowledge_cc_gate' });
    expect(result.ap_forfeited).toBeGreaterThan(0);
  });
});

describe('refused actions', () => {
  it('checks a conversation before anything is spent', () => {
    const state = newRun(1n);
    const [character = ''] = Object.keys(config.characters);
    const talk = (name: string, ap: number): Action => ({ type: 'converse', character: name, ap });
    expect(refused(state, talk(character, 0))).toBe('invalid_ap');
    expect(refused(state, talk('nobody', 1))).not.toBe('accepted');
    state.cantina.relationships = [{ character, level: config.path_depth.max_level, apSpent: 0 }];
    building(state, BAR, 3);
    expect(refused(state, talk(character, 1))).toBe('max_level');
  });

  it('checks a mission training before anything is spent', () => {
    const state = newRun(1n);
    building(state, HANGAR, 1);
    const train = (ap: number): Action => ({ type: 'train', family: 'exploration', ap });
    expect(refused(state, train(0))).toBe('invalid_ap');
    state.training = [{ family: 'exploration', level: 2, apSpent: 0 }];
    expect(refused(state, train(1))).toBe('building_level_cap');
    state.training = [{ family: 'exploration', level: config.path_depth.max_level, apSpent: 0 }];
    expect(refused(state, train(1))).toBe('max_level');
  });

  it('keeps the Harvester on regolith and buildings off it', () => {
    const state = newRun(1n);
    const free = state.tiles.filter((t) => !state.buildings.some((b) => b.tileX === t.q && b.tileY === t.r));
    const ground = free.find(
      (t) =>
        (t.q !== 0 || t.r !== 0) && t.isColonyZone && t.isExplored && t.tileType === 'terrain_empty' && !t.eventType,
    );
    const regolith = free.find((t) => t.tileType.startsWith('regolith_') && !t.eventType);
    if (!ground || !regolith) throw new Error('map without the two tiles');
    Object.assign(regolith, { isColonyZone: true, isExplored: true });
    state.buildings = state.buildings.filter((b) => b.buildingId !== HARVESTER);
    const place = (buildingId: number, t: { q: number; r: number }): Action => ({
      type: 'place',
      buildingId,
      q: t.q,
      r: t.r,
    });
    expect(refused(state, place(HARVESTER, ground))).toBe('harvester_needs_regolith');
    expect(refused(state, place(SCIENCELAB, regolith))).toBe('tile_not_buildable');
  });

  it('has nothing to salvage on a scanned tile without a find', () => {
    const state = newRun(1n);
    const tile = state.tiles.find((t) => !t.eventType);
    if (!tile) throw new Error('every tile has an event');
    tile.isDeepScanned = true;
    expect(refused(state, { type: 'salvage', q: tile.q, r: tile.r })).toBe('no_find');
  });
});

describe('where the hint bar sends spare AP', () => {
  function suffix(state: GameState): string | undefined {
    const hint = hintList(state, (key) => key).find((h) => h.key === 'hint_spend_remaining_ap');
    return hint?.textKey.replace('colony.onboarding_hint_spend_ap_', '');
  }

  function nothingToScout(): GameState {
    const state = newRun(1n);
    for (const tile of state.tiles) tile.isExplored = true;
    return state;
  }

  it('prefers the lab, then scouting, then the cantina', () => {
    const state = nothingToScout();
    building(state, BAR, 1);
    expect(suffix(state)).toBe('economy');
    building(state, SCIENCELAB, 1);
    expect(suffix(state)).toBe('research');
    expect(suffix(newRun(1n))).toBe('navigation');
  });

  it('falls back to construction, the hangar and finally nothing', () => {
    const state = nothingToScout();
    state.resources.regolith = 9999;
    expect(suffix(state)).toBe('construction');
    for (const b of state.buildings) b.level = 99;
    expect(suffix(state)).toBe('blocked');
    building(state, HANGAR, 99);
    expect(suffix(state)).toBe('hangar');
  });
});
