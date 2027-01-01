// What Sorel, Aldra and the stranger can do for the colony (owner 2026-12-30).
import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { buildingById, config } from '../src/data.ts';
import { act } from '../src/rules/actions.ts';
import { apTotal } from '../src/rules/ap.ts';
import { storyFigure } from '../src/rules/cantina.ts';
import { askStory, type StoryFigure } from '../src/rules/cantinaActions.ts';
import { secure, secureAp } from '../src/rules/encounters.ts';
import { dispatch, departureChance, hangarMissions } from '../src/rules/hangar.ts';
import { BAR, COMMAND_CENTER, HANGAR, HOUSING } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave, type GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const { help } = config.game.bar.story_encounter;
const FIGURES: StoryFigure[] = ['preacher', 'founder', 'stranger'];

const refusal = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};

/** The figure sits in the cantina, known on `level`; `skip` picks a later Sol. */
function meeting(slug: StoryFigure, level: number, skip = 0): GameState {
  const state = newRun(7n);
  build(state, BAR, 1);
  build(state, HANGAR, 1);
  ship(state);
  do state.tick++;
  while (storyFigure(state) !== slug || skip-- > 0);
  state.cantina.relationships = [{ character: slug, level, apSpent: 0 }];
  state.cantina.cast = { tick: state.tick, size: 1, figures: [`story_${slug}`] };
  return state;
}
function ship(state: GameState) {
  state.ships = [
    {
      id: 1,
      shipId: 85,
      bay: 1,
      state: 'docked',
      statusPoints: 20,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: null,
    },
  ];
}
const helped = (state: GameState): boolean => {
  askStory(state);
  return state.cantina.story.asked?.helped === true;
};
/** A figure that has just helped. */
function after(slug: StoryFigure): GameState {
  for (let skip = 0; skip < 60; skip++) {
    const state = meeting(slug, help.min_level, skip);
    if (helped(state)) return state;
  }
  throw new Error('never helped');
}

describe('asking a story figure', () => {
  it.each(FIGURES)('%s helps in about one of three talks, but never a stranger', (slug) => {
    const wins = (level: number) =>
      Array.from({ length: 90 }, (_, skip) => helped(meeting(slug, level, skip))).filter(Boolean).length;
    expect(wins(help.min_level - 1)).toBe(0);
    const share = wins(help.min_level) / 90;
    expect(Math.abs(share - 1 / (1 + help.stories))).toBeLessThan(0.15);
  });

  it('costs nothing, works once per Sol and always ends the same way', () => {
    const state = meeting('preacher', 1);
    const copy = structuredClone(state);
    const { amount } = state.apUsed;
    askStory(state);
    askStory(copy);
    expect(state.apUsed.amount).toBe(amount);
    expect(copy.cantina.story).toEqual(state.cantina.story);
    expect(
      refusal(() => {
        askStory(state);
      }),
    ).toBe('bar_information_already_resolved');
  });

  it('needs the figure to sit there', () => {
    const state = meeting('preacher', 1);
    state.cantina.cast = { tick: state.tick, size: 1, figures: ['merchant'] };
    expect(
      refusal(() => {
        askStory(state);
      }),
    ).toBe('not_present');
  });

  it('brings the help of each figure once per run', () => {
    for (let skip = 0; skip < 40; skip++) {
      const state = meeting('founder', 5, skip);
      state.cantina.story.helped = ['founder'];
      expect(helped(state)).toBe(false);
    }
  });

  it('the stranger promises no flight to a colony without a ship', () => {
    for (let skip = 0; skip < 40; skip++) {
      const state = meeting('stranger', 5, skip);
      state.ships = [];
      expect(helped(state)).toBe(false);
    }
  });

  it('is an action like every other', () => {
    const outcome = act(meeting('preacher', 1), { type: 'askStory' });
    expect(outcome.ok).toBe(true);
  });

  it('loads saves from before', () => {
    const raw = JSON.parse(JSON.stringify(newRun(7n))) as { cantina: { story?: unknown } };
    delete raw.cantina.story;
    expect(parseSave(raw).cantina.story).toEqual(newRun(7n).cantina.story);
  });
});

describe('Sorel', () => {
  it('two securings cost no AP, the third does', () => {
    const state = after('preacher');
    expect(help.preacher).toBe(2);
    build(state, COMMAND_CENTER, 1);
    build(state, HOUSING, 1);
    state.events.push({ tick: state.tick, event: 'encounter.storm_warning', area: 'encounter' });
    const { amount } = state.apUsed;
    expect(secureAp(state)).toBe(0);
    secure(state, COMMAND_CENTER, 1);
    secure(state, HOUSING, 1);
    expect(state.apUsed.amount).toBe(amount);
    expect(secureAp(state)).toBe(config.game.encounter.secure.ap_per_building);
  });
});

describe('Aldra', () => {
  it('two repairs cost no AP, only Regolith, even with no AP left', () => {
    let state = after('founder');
    expect(help.founder).toBe(2);
    state.resources.regolith = 500;
    build(state, HOUSING, 1);
    const worn = state.buildings.find((b) => b.buildingId === HOUSING);
    if (!worn) throw new Error('no housing');
    worn.statusPoints = 1;
    state.apUsed = { tick: state.tick, amount: apTotal(state) };
    const repair = { type: 'repair', buildingId: HOUSING, instanceId: worn.instanceId } as const;
    for (let i = 0; i < help.founder; i++) {
      const { regolith } = state.resources;
      const outcome = act(state, repair);
      if (!outcome.ok) throw new Error(outcome.error);
      ({ state } = outcome);
      expect(state.resources.regolith).toBeLessThan(regolith);
    }
    expect(buildingById(HOUSING).maxStatusPoints).toBeGreaterThan(
      state.buildings.find((b) => b.buildingId === HOUSING)?.statusPoints ?? 99,
    );
    expect(act(state, repair)).toMatchObject({ ok: false, error: 'ap_limit' });
  });
});

describe('the stranger', () => {
  const mission = { bay: 1, missionKey: 'mission_recon_flight', difficulty: 'normal' as const };

  it('the next flight succeeds, the one after that takes its chance again', () => {
    const state = after('stranger');
    state.resources.organics = 100;
    state.apUsed.amount = 0;
    const entry = config.missions.catalog.mission_recon_flight;
    expect(departureChance(state, entry, 'normal')).toBe(1);
    dispatch(state, mission);
    expect(departureChance(state, entry, 'normal')).toBeLessThan(1);
    expect(state.missions.at(-1)?.sure).toBe(true);
  });

  it('holds whatever the dice say', () => {
    const lands = (sure: boolean, seed: bigint) => {
      const state = after('stranger');
      state.seed = seed.toString();
      if (!sure) state.cantina.story.left.stranger = 0;
      state.resources.organics = 100;
      state.apUsed.amount = 0;
      dispatch(state, mission);
      for (let i = 0; i < 20 && state.missions.at(-1)?.state === 'active'; i++) {
        state.tick++;
        hangarMissions(state);
      }
      return state.missions.at(-1)?.succeeded;
    };
    const seeds = Array.from({ length: 30 }, (_, i) => BigInt(i + 1));
    expect(seeds.map((s) => lands(true, s))).toEqual(seeds.map(() => true));
    expect(seeds.map((s) => lands(false, s))).toContain(false);
  });
});
