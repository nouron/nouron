// Owner playtest 2026-12-29 and 2027-01-01: research in the techtree, knowledge progress in the cantina, loan apart from profit share.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { record } from '../src/events.ts';
import { hintList } from '../src/rules/hints.ts';
import { BAR, HANGAR, SCIENCELAB } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { type GameState, parseSave } from '../src/state.ts';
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

describe('research in the techtree', () => {
  it('has no screen of its own any more', async () => {
    const state = researched(2, 1);
    expect(await get(state, '/lab')).toEqual({ message: 'Not Found' });
    expect((await get(state, '/techtree'))['preview']).toBe(true);
    expect((await get(researched(2, 1, 1), '/techtree'))['preview']).toBe(false);
  });

  it('is where the hints about knowledge lead', () => {
    const state = newRun(501n);
    state.tick = config.game.onboarding.hint_no_knowledge_after_tick + 1;
    const hint = hintList(state, (key) => key).find((h) => h.key.endsWith('hint_4'));
    expect(hint?.targetUrl).toBe('/techtree?view=scientist');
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

it('the mission list names the yield per difficulty and what each ship brings from a find', async () => {
  const state = newRun(7n);
  build(state, HANGAR, 2);
  const tile = state.tiles.find((x) => x.eventType === 'find_medium');
  Object.assign(tile ?? {}, { isExplored: true, isDeepScanned: true, findAmount: 8 });
  const catalog = (await get(state, '/hangar'))['missionCatalog'] as {
    key: string;
    at_once: string[];
    ap_cost: number;
    duration: number;
    targets: { carry: Record<string, number> }[] | null;
    difficulty_options: { key: string; reward_label: string }[];
  }[];
  const mission = (key: string) => catalog.find((m) => m.key === key);
  const { credits } = config.missions.catalog.mission_courier_run.reward;
  const { reward_multiplier: factor } = config.game.missions.difficulty;
  expect(mission('mission_courier_run')?.difficulty_options.map((o) => o.reward_label)).toEqual([
    expect.stringContaining(String(Math.round(credits * factor.easy))),
    expect.stringContaining(String(credits)),
  ]);
  // One of the two sectors is left on the easy flight.
  expect(mission('mission_recon_flight')?.difficulty_options.map((o) => o.reward_label)).toEqual([
    'missions.reward_reveal_tiles_one 1',
    'missions.reward_reveal_tiles 2',
  ]);
  const { load } = config.game.finds.types.find_medium;
  expect(mission('mission_find_salvage')).toMatchObject({
    ap_cost: config.game.finds.flight.ap_cost,
    duration: 1,
    at_once: ['drone'],
    targets: [{ carry: { drone: load, freighter: 8 } }],
  });
});

it('a save from before the several loads still opens, with full finds and nothing under way', () => {
  const old = JSON.parse(JSON.stringify(newRun(7n))) as {
    salvageDue?: number;
    tiles: { findAmount?: number | null }[];
  };
  delete old.salvageDue;
  for (const tile of old.tiles) delete tile.findAmount;
  const state = parseSave(old);
  expect(state.salvageDue).toBe(0);
  expect(state.tiles.every((t) => t.findAmount === null)).toBe(true);
});

describe('the filters of the techtree', () => {
  it('opens the ship view only with a working hangar', async () => {
    const works = async (state: GameState) => (await get(state, '/techtree'))['hangar_works'];
    const state = newRun(501n);
    expect(await works(state)).toBe(false);
    build(state, HANGAR, 1);
    expect(await works(state)).toBe(true);
    for (const b of state.buildings) if (b.buildingId === HANGAR) b.statusPoints = 0;
    expect(await works(state)).toBe(false);
  });
});
