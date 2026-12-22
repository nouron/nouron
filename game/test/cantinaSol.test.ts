import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { advisorId } from '../src/rules/ap.ts';
import { BAR } from '../src/rules/ids.ts';
import { cantinaSol, meet, openEncounter, storyFigure } from '../src/rules/cantina.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const bar = config.game.bar;

/** Runs the Sol tick of the cantina for `sols` Sols and hands every state to `look`. */
function sols(state: GameState, sols: number, look: (s: GameState) => void = () => undefined): void {
  for (let i = 1; i <= sols; i++) {
    state.tick = i;
    cantinaSol(state);
    look(state);
  }
}

const colony = (level: number, seed = 7n) => {
  const state = newRun(seed);
  build(state, BAR, level);
  return state;
};

describe('cantina Sol tick', () => {
  it('creates nothing without a cantina', () => {
    const state = colony(0);
    sols(state, 60);
    expect(state.cantina.offers).toEqual([]);
    expect(state.cantina.encounters).toEqual([]);
    expect(state.cantina.concerns).toEqual([]);
    expect(state.cantina.informations).toEqual([]);
  });

  it('is repeatable for a seed and differs between seeds', () => {
    const run = (seed: bigint) => {
      const state = colony(2, seed);
      sols(state, 40);
      return state.cantina;
    };
    expect(run(7n)).toEqual(run(7n));
    expect(run(7n)).not.toEqual(run(8n));
  });

  it.each([1, 3, 5])('level %s keeps guest offers within its limits and gives them its duration', (level) => {
    const state = colony(level);
    let seen = 0;
    sols(state, 80, (s) => {
      const open = s.cantina.offers.filter((o) => !o.accepted && o.expiresTick > s.tick && !o.fromMerchant);
      expect(open.length).toBeLessThanOrEqual(bar.level_max_concurrent[level as 1]);
      for (const o of s.cantina.offers.filter((x) => x.rollKey >= s.tick * 100 && x.rollKey < s.tick * 100 + 50)) {
        expect(o.expiresTick).toBe(s.tick + bar.level_offer_duration[level as 1]);
        seen++;
      }
    });
    expect(seen).toBeGreaterThan(0);
  });

  it('guest offers are barter between two resources or a rare Regolith sale, in lots of five', () => {
    const state = colony(3);
    sols(state, 120);
    const offers = state.cantina.offers;
    expect(offers.length).toBeGreaterThan(0);
    for (const o of offers) {
      if (o.getResourceId === 1) {
        expect(o.giveResourceId).toBe(3);
      } else {
        expect([3, 4, 5]).toContain(o.giveResourceId);
        expect([3, 4, 5]).toContain(o.getResourceId);
        expect(o.giveResourceId).not.toBe(o.getResourceId);
      }
      expect(o.giveAmount % 5).toBe(0);
      expect(o.getAmount).toBeGreaterThanOrEqual(1);
      expect(o.fromMerchant).toBe(false);
    }
  });

  it('a higher trader rank brings more guests', () => {
    const count = (rank: number) => {
      const state = colony(5);
      if (rank > 0) hire(state, advisorId('trader'), rank);
      let guests = 0;
      sols(state, 150, (s) => {
        guests += s.cantina.offers.filter((o) => o.rollKey >= s.tick * 100 && o.rollKey < s.tick * 100 + 50).length;
      });
      return guests;
    };
    expect(count(3)).toBeGreaterThan(count(0));
  });

  it('keeps at most one open encounter, one open concern and one open piece of information', () => {
    const state = colony(5);
    const types = new Set<string>();
    let encounters = 0;
    let concerns = 0;
    let informations = 0;
    sols(state, 200, (s) => {
      expect(s.cantina.encounters.filter(openEncounter(s.tick)).length).toBeLessThanOrEqual(1);
      expect(s.cantina.concerns.filter((c) => !c.resolved && c.expiresTick > s.tick).length).toBeLessThanOrEqual(1);
      expect(s.cantina.informations.filter((c) => !c.resolved && c.expiresTick > s.tick).length).toBeLessThanOrEqual(1);
      for (const e of s.cantina.encounters) types.add(e.type);
      encounters = Math.max(encounters, s.cantina.encounters.length);
      concerns = Math.max(concerns, s.cantina.concerns.length);
      informations = Math.max(informations, s.cantina.informations.length);
    });
    expect([...types].sort()).toEqual(['auction', 'contract', 'wager']);
    expect(concerns).toBeGreaterThan(0);
    expect(informations).toBeGreaterThan(0);
    expect(encounters).toBeGreaterThan(0);
  });

  it('encounters carry the terms of their type and level', () => {
    const state = colony(4);
    sols(state, 200);
    const rules = bar.encounter;
    for (const e of state.cantina.encounters) {
      expect(e.expiresTick).toBe(e.createdTick + rules.offer_duration);
      expect(e.accepted).toBe(false);
      if (e.type === 'wager') {
        expect(e.giveResourceId).toBe(rules.wager.stake_resource_id);
        expect(e.giveAmount).toBe(rules.wager.stake_amount_per_level[4]);
        expect(e.winChance).toBe(rules.wager.win_chance);
      } else if (e.type === 'auction') {
        expect(e.giveResourceId).toBe(rules.auction.give_resource_id);
        expect(e.creditsAmount).toBe(rules.auction.payout_credits_per_level[4]);
      } else {
        expect(e.giveResourceId).toBeNull();
        expect(e.durationTicks).toBe(rules.contract.duration_ticks);
        expect(e.creditsAmount).toBe(rules.contract.credits_per_tick_per_level[4]);
      }
    }
  });

  it('the same figure does not bring a concern again within its cooldown', () => {
    const state = colony(5);
    sols(state, 300);
    const bySlug = new Map<string, number[]>();
    for (const c of state.cantina.concerns) bySlug.set(c.slug, [...(bySlug.get(c.slug) ?? []), c.createdTick]);
    // Only the recent ones stay in the list, but within it the gap is kept.
    for (const ticks of bySlug.values())
      for (let i = 1; i < ticks.length; i++)
        expect((ticks[i] ?? 0) - (ticks[i - 1] ?? 0)).toBeGreaterThanOrEqual(
          config.game.bar.concern.character_cooldown_sols,
        );
  });

  it('pays an accepted contract every Sol until it ends, then closes it', () => {
    const state = colony(1);
    state.cantina.encounters.push({
      createdTick: 1,
      type: 'contract',
      giveResourceId: null,
      giveAmount: null,
      winChance: null,
      creditsAmount: 40,
      durationTicks: 3,
      expiresTick: 3,
      accepted: true,
      resolved: false,
      endsTick: 4,
    });
    const credits = state.resources.credits;
    state.tick = 2;
    cantinaSol(state);
    state.tick = 3;
    cantinaSol(state);
    expect(state.resources.credits).toBe(credits + 80);
    expect(state.cantina.encounters[0]?.resolved).toBe(false);
    state.tick = 4;
    cantinaSol(state);
    expect(state.resources.credits).toBe(credits + 120);
    expect(state.cantina.encounters[0]?.resolved).toBe(true);
    state.tick = 5;
    cantinaSol(state);
    expect(state.resources.credits).toBe(credits + 120);
  });

  it('pays contracts even when the cantina is gone', () => {
    const state = colony(0);
    state.cantina.encounters.push({
      createdTick: 1,
      type: 'contract',
      giveResourceId: null,
      giveAmount: null,
      winChance: null,
      creditsAmount: 10,
      durationTicks: 3,
      expiresTick: 3,
      accepted: true,
      resolved: false,
      endsTick: 9,
    });
    state.tick = 2;
    const credits = state.resources.credits;
    cantinaSol(state);
    expect(state.resources.credits).toBe(credits + 10);
  });
});

describe('story figures and acquaintances', () => {
  it('a story figure comes with its chance and is one of the configured slugs', () => {
    const state = colony(1);
    const seen = new Set<string | null>();
    for (let tick = 1; tick <= 200; tick++) {
      state.tick = tick;
      seen.add(storyFigure(state));
    }
    expect(seen.has(null)).toBe(true);
    for (const slug of seen) if (slug !== null) expect(bar.story_encounter.slugs).toContain(slug);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('a story figure unlocks a codex entry and becomes an acquaintance once', () => {
    const state = colony(1);
    sols(state, 200);
    const unlocked = Object.keys(state.cantina.codex);
    expect(unlocked.length).toBeGreaterThan(0);
    const names = state.cantina.relationships.map((r) => r.character);
    expect(new Set(names).size).toBe(names.length);
    for (const slug of bar.story_encounter.slugs) if (unlocked.includes(slug)) expect(names).toContain(slug);
  });

  it('meet adds a known character once and ignores unknown names', () => {
    const state = newRun(7n);
    meet(state, 'preacher');
    meet(state, 'preacher');
    meet(state, 'nobody');
    expect(state.cantina.relationships.filter((r) => r.character === 'preacher')).toEqual([
      { character: 'preacher', level: 0, apSpent: 0 },
    ]);
    expect(state.cantina.relationships.some((r) => r.character === 'nobody')).toBe(false);
  });
});
