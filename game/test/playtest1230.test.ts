// Owner playtest 2026-12-30: storm on a healthy building, AP package for research, guests not met yet.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { advisorId } from '../src/rules/ap.ts';
import { cantinaSol, storyFigure } from '../src/rules/cantina.ts';
import { BAR, SCIENCELAB } from '../src/rules/ids.ts';
import { addKnowledgeAp, knowledgeProgress, takesAp } from '../src/rules/knowledge.ts';
import { newRun } from '../src/rules/newRun.ts';
import { presentCharacters } from '../src/rules/presence.ts';
import { economyTick } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const GEOLOGY = config.knowledge.geology.id;
const AGRONOMY = config.knowledge.agronomy.id;

async function get(state: GameState, path: string) {
  const run = { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const api = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify({ run, profile: emptyProfile() })),
      texts: {},
      translate: (key: string, params: object = {}) => [key, ...Object.values(params).map(String)].join(' '),
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  return (await api.handle('GET', path, null)).body as Record<string, unknown>;
}

describe('a storm on a building the player saw in good condition', () => {
  function struck(status: number, secured = false): number {
    const state = newRun(1n);
    state.tick = 5;
    build(state, BAR, 1);
    const bar = state.buildings.find((b) => b.buildingId === BAR);
    if (!bar) throw new Error('no cantina');
    bar.statusPoints = status;
    const warningTick = 6 - config.game.encounter.storm.warning_sols;
    state.events.push({ tick: warningTick, event: 'encounter.storm_warning', area: 'encounter' });
    if (secured) state.secured.push({ tick: 5, warningTick, buildingId: BAR, instanceId: 1 });
    economyTick(state);
    return bar.statusPoints;
  }

  it.each([20, 14, 13.9, 13.3, 13.2])('never breaks it (%d of 20)', (status) => {
    expect(struck(status)).toBeGreaterThan(0);
    expect(struck(status)).toBeLessThan(status - 5); // it is still hit
  });

  it('spares it when secured, whatever the wear of that Sol', () => {
    expect(struck(13.3, true)).toBeGreaterThanOrEqual(12);
  });

  it('still destroys an unsecured building that was already damaged', () => {
    expect(struck(13)).toBe(0);
  });
});

describe('the AP package of the merchant', () => {
  const AMOUNT = config.game.merchant.items.ap_flex.ap_amount;

  function bought(lab = 0): GameState {
    const state = newRun(1n);
    state.tick = 20;
    state.resources.credits = 5000;
    build(state, BAR, 1);
    if (lab) build(state, SCIENCELAB, lab);
    state.merchant.visits.push({
      tickStart: 20,
      tickEnd: 21,
      visited: true,
      items: [{ type: 'ap_flex', cost: 1, sold: false }],
    });
    const result = act(state, { type: 'buyItem', visit: 20, item: 'ap_flex' } satisfies Action);
    if (!result.ok) throw new Error(result.error);
    return result.state;
  }
  function investAll(state: GameState, id: number): number {
    let clicks = 0;
    while (takesAp(state, id) && clicks < 50) {
      addKnowledgeAp(state, id, 1);
      clicks++;
    }
    return clicks;
  }

  it.each([0, 1])('goes into one knowledge past its daily limit (lab level %d)', (lab) => {
    expect(investAll(bought(lab), GEOLOGY)).toBe(1 + AMOUNT);
  });

  it('adds to the limit the scientist raises', () => {
    const state = bought(1);
    hire(state, advisorId('scientist'), 1);
    state.resources.trust = 100;
    expect(investAll(state, GEOLOGY)).toBe(2 + AMOUNT);
  });

  it('is there once, however the AP are spread', () => {
    const state = bought(1);
    addKnowledgeAp(state, GEOLOGY, 4); // one of the daily limit, three of the package
    expect(knowledgeProgress(state, AGRONOMY).apCap).toEqual({
      cap: 1 + AMOUNT - 3,
      spent: 0,
      remaining: 1 + AMOUNT - 3,
    });
    expect(knowledgeProgress(state, GEOLOGY).apCap).toEqual({ cap: 1 + AMOUNT, spent: 4, remaining: AMOUNT - 3 });
  });

  it('ends with the Sol', () => {
    const state = bought(1);
    state.tick++;
    expect(investAll(state, GEOLOGY)).toBe(1);
  });
});

describe('guests the player has not met', () => {
  const newGuests = async (state: GameState) => (await get(state, '/shell'))['new_guests'];

  function withGuest(): GameState {
    const state = newRun(1n);
    state.tick = 5;
    build(state, BAR, 1);
    state.cantina.concerns.push({ createdTick: 5, expiresTick: 8, slug: 'sorel', resolved: false });
    return state;
  }

  it('are counted until the first talk', async () => {
    const state = withGuest();
    const guests = presentCharacters(structuredClone(state)).filter((slug) => slug !== 'bartender');
    expect(guests).toHaveLength(1);
    expect(await newGuests(state)).toBe(1);
    state.cantina.relationships.push({ character: guests[0] ?? '', level: 0, apSpent: 1 });
    expect(await newGuests(state)).toBe(0);
  });

  it('include a figure with a story on its first Sol only', async () => {
    const state = newRun(1n);
    state.tick = 5;
    build(state, BAR, 1);
    const counted: number[] = [];
    for (const visit of [1, 2]) {
      const story = config.game.bar.story_encounter.slugs[0] ?? '';
      do state.tick++;
      while (storyFigure(state) !== story);
      Object.assign(state.cantina, { offers: [], encounters: [], concerns: [], informations: [] });
      if (visit === 1) state.cantina.relationships = [];
      cantinaSol(state);
      Object.assign(state.cantina, { offers: [], encounters: [], concerns: [], informations: [] });
      expect(presentCharacters(structuredClone(state))).toContain(story);
      counted.push((await newGuests(state)) as number);
    }
    expect(counted).toEqual([1, 0]);
  });

  it('are none without a working cantina', async () => {
    expect(await newGuests(newRun(1n))).toBe(0);
    const state = withGuest();
    for (const b of state.buildings) if (b.buildingId === BAR) b.statusPoints = 0;
    expect(await newGuests(state)).toBe(0);
  });
});
