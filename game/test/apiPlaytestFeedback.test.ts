// Owner playtest 2026-12-29: lab screen of its own, knowledge progress in the cantina, loan apart from profit share.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { record } from '../src/events.ts';
import { BAR, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, openTask } from './stateHelpers.ts';

const GEOLOGY = config.knowledge.geology.id;

async function get(state: GameState, path: string, dismissed: string[] = []) {
  const run = { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const api = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify({ run, profile: { ...emptyProfile(), dismissed } })),
      texts: {},
      translate: (key: string, params: object = {}) => [key, ...Object.values(params).map(String)].join(' '),
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  return (await api.handle('GET', path, null)).body as Record<string, unknown>;
}

function researched(level: number, apSpent: number, lab = 0): GameState {
  const state = newRun(501n);
  if (lab) build(state, SCIENCELAB, lab);
  build(state, BAR, 1);
  state.knowledge = [{ researchId: GEOLOGY, level, apSpent, statusPoints: 20 }];
  return state;
}

describe('the lab screen', () => {
  it('lists every knowledge and nothing else, the same as the techtree shows it', async () => {
    const state = researched(2, 1);
    const lab = await get(state, '/lab');
    const { phases } = (await get(state, '/techtree')) as { phases: { items: { type: string }[] }[] };
    expect(lab['knowledge']).toEqual(phases.flatMap((p) => p.items).filter((i) => i.type === 'research'));
    expect(lab['knowledge']).toHaveLength(Object.keys(config.knowledge).length);
    expect(lab['preview']).toBe(true);
    expect((await get(researched(2, 1, 1), '/lab'))['preview']).toBe(false);
  });

  it('explains itself once, apart from the techtree', async () => {
    const state = newRun(501n);
    expect((await get(state, '/lab', ['visit_techtree']))['first_visit']).toBe(true);
    expect((await get(state, '/lab', ['visit_lab']))['first_visit']).toBe(false);
    expect((await get(state, '/techtree', ['visit_lab']))['first_visit']).toBe(true);
  });
});

describe('the choice of a knowledge in the cantina', () => {
  const progress = async (state: GameState) =>
    ((await get(state, '/cantina'))['knowledgeOptions'] as { id: number; progress: string }[]).find(
      (o) => o.id === GEOLOGY,
    )?.progress;

  it('names level and AP with a lab', async () => {
    const state = researched(2, 1, 1);
    const { phases } = (await get(state, '/techtree')) as {
      phases: { items: { type: string; id: number; ap_for_levelup: number; max_level: number }[] }[];
    };
    const card = phases.flatMap((p) => p.items).find((i) => i.type === 'research' && i.id === GEOLOGY);
    expect(await progress(state)).toBe(
      `knowledge.progress_exact 2 ${String(card?.max_level)} 1 ${String(card?.ap_for_levelup)}`,
    );
  });

  it('stays rough without a lab', async () => {
    expect(await progress(researched(2, 1))).toBe('knowledge.progress_rough 2 knowledge.rough_progress_1');
    expect(await progress(researched(2, 0))).toBe('knowledge.progress_level 2');
    expect(await progress(researched(0, 0))).toBe('knowledge.progress_none');
  });

  it('names only the level at the top', async () => {
    const top = Math.max(...Object.keys(config.knowledge.geology.levelup_costs).map(Number));
    expect(await progress(researched(top, 0, 1))).toBe(`knowledge.progress_level ${String(top)}`);
  });
});

describe('the repayment card', () => {
  const card = async (paid: number, extraDebt = 0) => {
    const { start_loan, tasks } = config.game.run;
    const { rate, target } = tasks.task_nexus_repayment;
    const state = newRun(501n);
    openTask(state, 'task_nexus_repayment', target);
    for (let i = 0; i < paid; i++) record(state, 'colony.nexus_repayment', { cost: rate });
    state.run.nexusDebt = Math.max(0, start_loan - paid * rate) + extraDebt;
    return (await get(state, '/command-center'))['nexusRepayment'] as Record<string, unknown>;
  };

  it('counts loan instalments and profit share apart', async () => {
    expect(await card(2)).toMatchObject({ loan: { done: 2, target: 3 }, share: { done: 0, target: 5 } });
    expect(await card(3)).toMatchObject({ loan: { done: 3, target: 3 }, share: { done: 0, target: 5 }, debt: 0 });
    expect(await card(6)).toMatchObject({ loan: { done: 3, target: 3 }, share: { done: 3, target: 5 }, debt: 0 });
  });
});
