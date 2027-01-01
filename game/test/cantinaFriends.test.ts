import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { BAR } from '../src/rules/ids.ts';
import { presentCharacters, seat } from '../src/rules/presence.ts';
import { addOffer } from '../src/rules/cantina.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const { min_level: minLevel, chance_pct: chance } = config.game.bar.friend_visit;

/** A colony with a cantina in which nobody has any business. */
function quiet(friends: Record<string, number>): GameState {
  const state = newRun(7n);
  build(state, BAR, 1);
  const { cantina } = state;
  Object.assign(cantina, { offers: [], encounters: [], concerns: [], informations: [], cast: null });
  state.merchant.visits = [];
  cantina.relationships = Object.entries(friends).map(([character, level]) => ({ character, level, apSpent: 0 }));
  return state;
}

/** Who sits there on each of `sols` Sols, without Tomas and the figures that only tell a story. */
function visits(state: GameState, sols: number): string[][] {
  const known = new Set(state.cantina.relationships.map((r) => r.character));
  return Array.from({ length: sols }, (_, i) => {
    state.tick = i + 1;
    state.cantina.cast = null;
    return presentCharacters(state).filter((slug) => slug !== 'bartender' && known.has(slug));
  });
}

describe('relationship costs (owner 2026-12-30)', () => {
  it('asks 2 AP more for every further level', () => {
    const costs = Object.values<number>(config.path_depth.levelup_ap.character);
    expect(costs).toHaveLength(config.path_depth.max_level);
    for (let i = 1; i < costs.length; i++) expect((costs[i] ?? 0) - (costs[i - 1] ?? 0)).toBe(2);
  });
});

describe('friends drop by without any business (owner 2026-12-30)', () => {
  it('about as often as the config says, and every friend gets a turn', () => {
    const seen = visits(quiet({ mechanic: minLevel, prospector: minLevel + 1 }), 400);
    const share = (100 * seen.filter((s) => s.length > 0).length) / seen.length;
    expect(Math.abs(share - chance)).toBeLessThan(10);
    expect(new Set(seen.flat())).toEqual(new Set(['mechanic', 'prospector']));
    expect(Math.max(...seen.map((s) => s.length))).toBe(1);
  });

  it('not before the relationship is close enough', () => {
    expect(visits(quiet({ mechanic: minLevel - 1 }), 100).flat()).toEqual([]);
  });

  it('stays the same person all Sol, also after another look', () => {
    const state = quiet({ mechanic: minLevel, prospector: minLevel, doctor: minLevel });
    for (let tick = 1; tick <= 40; tick++) {
      state.tick = tick;
      const first = presentCharacters(state);
      expect(presentCharacters(state)).toEqual(first);
    }
  });

  it('never takes the place of a guest with business', () => {
    const state = quiet({ mechanic: minLevel });
    for (let tick = 1; tick <= 60; tick++) {
      state.tick = tick;
      state.cantina.offers = [];
      for (const i of [0, 1, 2]) addOffer(state, tick * 100 + i, false, tick + 1, [3, 1, 5, 1]);
      const guests = (friends: boolean) => {
        const look = structuredClone(state);
        if (!friends) look.cantina.relationships = [];
        return seat(look).filter((key) => !key.startsWith('friend_'));
      };
      expect(guests(true)).toEqual(guests(false));
    }
  });

  it('nobody sits there twice', () => {
    const all = Object.fromEntries(Object.keys(config.characters).map((slug) => [slug, minLevel]));
    const state = quiet(all);
    for (let tick = 1; tick <= 60; tick++) {
      state.tick = tick;
      state.cantina.concerns = [{ slug: 'mechanic', createdTick: tick, expiresTick: tick + 2, resolved: false }];
      const here = presentCharacters(state);
      expect(new Set(here).size).toBe(here.length);
    }
  });
});
