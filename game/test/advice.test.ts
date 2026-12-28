// What the hired advisors have to say about the path buildings and the open objectives.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { adviceList } from '../src/rules/advice.ts';
import { activeHint, hintList } from '../src/rules/hints.ts';
import { BAR, COMMAND_CENTER, HANGAR, HOUSING, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire, openTask } from './stateHelpers.ts';

const rules = config.game.onboarding.advice;
const t = (key: string, params: Record<string, string | number> = {}) =>
  [key, ...Object.values(params).map(String)].join('|');
const { scientist, pilot, trader } = config.advisors;

/** A colony in the displayed Sol `sol` with room to grow and all path advisors hired. */
function colony(sol: number): GameState {
  const state = newRun(7n);
  state.tick = sol - 1;
  build(state, COMMAND_CENTER, 3);
  build(state, HOUSING, 6);
  state.resources.supply = 99;
  for (const { id } of [scientist, pilot, trader]) hire(state, id, 1);
  return state;
}
const keys = (state: GameState) => adviceList(state, t).map((a) => a.key);
const text = (state: GameState, key: string) => adviceList(state, t).find((a) => a.key === key)?.text ?? '';
const row = (state: GameState, id: number) => {
  const found = state.buildings.find((b) => b.buildingId === id);
  if (!found) throw new Error('not built');
  return found;
};

describe('advice about a path building left at level 1', () => {
  it.each([
    [BAR, 'advice_cantina', 'trader'],
    [HANGAR, 'advice_hangar', 'pilot'],
  ])('building %i: %s, from the configured Sol until late in the run', (id, key, advisor) => {
    const state = colony(rules.from_sol - 1);
    build(state, id, 1);
    expect(keys(state)).toEqual([]);
    state.tick = rules.from_sol - 1;
    expect(adviceList(state, t)).toMatchObject([{ key, advisor }]);
    state.tick = rules.general_until_sol;
    expect(keys(state)).toEqual([]);
  });

  it('a building that has only just been built gets time first', () => {
    const state = colony(rules.from_sol + 10);
    build(state, BAR, 1);
    row(state, BAR).placedAtTick = state.tick - rules.min_age_sols + 1;
    expect(keys(state)).toEqual([]);
    row(state, BAR).placedAtTick = state.tick - rules.min_age_sols;
    expect(keys(state)).toEqual(['advice_cantina']);
  });

  it('ends once the upgrade has begun or is done', () => {
    const state = colony(rules.from_sol);
    build(state, BAR, 1);
    row(state, BAR).apSpent = 1;
    expect(keys(state)).toEqual([]);
    row(state, BAR).apSpent = 0;
    build(state, BAR, 2);
    expect(keys(state)).toEqual([]);
  });

  it('is silent without the advisor, while the Nexus holds them, and after the run', () => {
    const state = colony(rules.from_sol);
    build(state, BAR, 1);
    const consul = state.advisors.find((a) => a.personellId === trader.id);
    if (!consul) throw new Error('not hired');
    consul.lockedUntilTick = state.tick + 5;
    expect(keys(state)).toEqual([]);
    consul.lockedUntilTick = null;
    expect(keys(state)).toEqual(['advice_cantina']);
    state.run.status = 'failed';
    expect(keys(state)).toEqual([]);
    state.run.status = 'active';
    state.advisors = [];
    expect(keys(state)).toEqual([]);
  });

  it('names what stands in the way: the Command Center first, then free colonists', () => {
    const state = colony(rules.from_sol);
    build(state, BAR, 1);
    expect(text(state, 'advice_cantina')).not.toContain('advice_first');
    state.resources.supply = 0;
    expect(text(state, 'advice_cantina')).toContain('advisors.advice_first_colonists|6');
    build(state, COMMAND_CENTER, 1);
    expect(text(state, 'advice_cantina')).toContain('advisors.advice_first_cc|2');
    expect(text(state, 'advice_cantina')).not.toContain('advice_first_colonists');
  });
});

describe('advice about an open objective', () => {
  function withTask(sol: number, task: string, target: number): GameState {
    const state = colony(sol);
    state.run.phase = 2;
    state.run.phase2StartTick = 0;
    openTask(state, task, target);
    return state;
  }

  it('regulars: long conversations, until the cantina reaches level 3', () => {
    const state = withTask(rules.objective_from_sol, 'task_cantina_circle', 18);
    build(state, BAR, 1);
    expect(keys(state)).toEqual(['advice_circle']);
    build(state, BAR, 2);
    expect(keys(state)).toEqual(['advice_circle']);
    build(state, BAR, 3);
    expect(keys(state)).toEqual([]);
  });

  it('before its Sol the general advice speaks', () => {
    const state = withTask(rules.objective_from_sol - 1, 'task_cantina_circle', 18);
    build(state, BAR, 1);
    expect(keys(state)).toEqual(['advice_cantina']);
  });

  it('a finished or still hidden objective is not mentioned', () => {
    const state = withTask(rules.objective_from_sol, 'task_cantina_circle', 18);
    build(state, BAR, 2);
    const [objective] = state.run.objectives;
    if (!objective) throw new Error('no objective');
    objective.completedAt = 3;
    expect(keys(state)).toEqual([]);
    objective.completedAt = null;
    // Third in line and phase 2 has just begun: the card is still face down.
    state.run.objectives.unshift({ ...objective, taskKey: 'x' }, { ...objective, taskKey: 'y' });
    state.run.phase2StartTick = state.tick;
    expect(keys(state)).toEqual([]);
  });

  it('mission range: how many kinds the drones fly, and what the freighter adds', () => {
    const state = withTask(rules.from_sol, 'task_mission_variety', 9);
    build(state, HANGAR, 1);
    expect(keys(state)).toEqual(['advice_missions']);
    expect(text(state, 'advice_missions')).toBe('advisors.advice_missions|5|9|4');
  });

  it('broad expertise: names the missing buildings while the open fields cannot reach the target', () => {
    const state = withTask(rules.from_sol, 'task_research_breadth', 13);
    build(state, SCIENCELAB, 3);
    expect(keys(state)).toEqual(['advice_subjects']);
    const said = text(state, 'advice_subjects');
    for (const name of ['hangar', 'infirmary', 'bar', 'securityHub']) expect(said).toContain(`building_${name}`);
    expect(said).toContain('building_infirmary (techtree.knowledge_health)');
    expect(said).not.toContain('commandCenter');
    build(state, HANGAR, 2);
    build(state, BAR, 2);
    expect(keys(state)).toEqual([]);
  });

  it.each(['task_research_lead', 'task_research_breadth'])(
    '%s: a level-3 lab pays only while many levels are missing',
    (task) => {
      const state = withTask(rules.objective_from_sol, task, 13);
      build(state, SCIENCELAB, 1);
      build(state, HANGAR, 2);
      build(state, BAR, 2);
      expect(keys(state)).toEqual(['advice_lab']);
      const [objective] = state.run.objectives;
      if (!objective) throw new Error('no objective');
      objective.current = 13 - rules.lab_min_open_levels + 1;
      expect(keys(state)).toEqual([]);
    },
  );
});

describe('how the hint bar announces it', () => {
  it('one line per advisor with a link to the card, gone once read', () => {
    const state = colony(rules.from_sol);
    build(state, BAR, 1);
    const hint = hintList(state, t).find((h) => h.key === 'advice_cantina');
    expect(hint).toMatchObject({
      textKey: 'colony.onboarding_hint_advice',
      textParams: { advisor: 'advisors.trader' },
      targetUrl: '/advisors?advisor=trader',
    });
    const before = hintList(state, t).map((h) => h.key);
    expect(before.indexOf('advice_cantina')).toBeLessThan(before.indexOf('hint_spend_remaining_ap'));
    const others = before.filter((k) => k !== 'advice_cantina' && k !== 'hint_spend_remaining_ap');
    expect(activeHint(state, t, others)?.key).toBe('advice_cantina');
    expect(activeHint(state, t, [...others, 'advice_cantina'])?.key).toBe('hint_spend_remaining_ap');
  });

  it('every key fits the dismiss endpoint', () => {
    for (const key of ['cantina', 'circle', 'subjects', 'lab', 'hangar', 'missions'])
      expect(`advice_${key}`.length).toBeLessThanOrEqual(20);
  });
});

describe('advice in the menu and on the advisor card', () => {
  function player(hintsEnabled: boolean) {
    const state = colony(rules.from_sol);
    build(state, BAR, 1);
    const run = { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
    const store = memorySessionStore(JSON.stringify({ run, profile: { ...emptyProfile(), hintsEnabled } }));
    const deps = { store, texts: {}, translate: (k: string) => k, newSeed: () => 1, today: () => 'today' };
    const api = createLocalApi(deps, routes);
    return {
      count: async () => ((await api.handle('GET', '/shell', null)).body as { advice_count: number }).advice_count,
      card: async () => {
        const { slots } = (await api.handle('GET', '/advisors', null)).body as { slots: { advice?: unknown }[] };
        return slots.flatMap((s) => (s.advice ? [s.advice] : []));
      },
      read: () => api.handle('POST', '/hint/dismiss', { hint_key: 'advice_cantina' }),
    };
  }

  it('counts until it is read; the text stays', async () => {
    const { count, card, read } = player(true);
    expect(await count()).toBe(1);
    expect(await card()).toMatchObject([{ key: 'advice_cantina', unread: true }]);
    await read();
    expect(await count()).toBe(0);
    expect(await card()).toMatchObject([{ key: 'advice_cantina', unread: false }]);
  });

  it('with hints switched off nothing is announced, the card still speaks', async () => {
    const { count, card } = player(false);
    expect(await count()).toBe(0);
    expect(await card()).toHaveLength(1);
  });
});
