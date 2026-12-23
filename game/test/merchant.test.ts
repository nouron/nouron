import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { BAR, TRADING_POST } from '../src/rules/ids.ts';
import { buyItem, merchantSol, openMerchant } from '../src/rules/merchant.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const rules = config.game.merchant;

function refusal(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
}

/** A colony with a cantina, stepped Sol by Sol until Corvan arrives; returns the Sol of the visit. */
function untilVisit(state: GameState, limit = 60): number {
  build(state, BAR, 1);
  for (let sol = 0; sol < limit; sol++) {
    state.tick = sol;
    merchantSol(state);
    if (state.merchant.visits.length > 0) return sol;
  }
  throw new Error('Corvan did not come');
}

describe('Corvan visits', () => {
  it('stays away without a cantina and before the earliest Sol', () => {
    const state = newRun(7n);
    state.tick = rules.first_appearance_max;
    merchantSol(state);
    expect(state.merchant.visits).toEqual([]);
    build(state, BAR, 1);
    state.tick = rules.first_appearance_min - 1;
    merchantSol(state);
    expect(state.merchant.visits).toEqual([]);
  });

  it('first arrives within the configured window and stays for the configured Sols', () => {
    const state = newRun(7n);
    const sol = untilVisit(state);
    expect(sol).toBeGreaterThanOrEqual(rules.first_appearance_min);
    expect(sol).toBeLessThanOrEqual(rules.first_appearance_max);
    const [visit] = state.merchant.visits;
    expect(visit).toMatchObject({ tickStart: sol, tickEnd: sol + rules.duration_ticks - 1, visited: false });
    expect(visit?.items).toHaveLength(rules.items_count);
    expect(new Set(visit?.items.map((i) => i.type)).size).toBe(rules.items_count);
    expect(
      visit?.items.every((i) => !i.sold && i.cost === (rules.items as Record<string, { cost: number }>)[i.type]?.cost),
    ).toBe(true);
    expect(state.events.some((e) => e.event === 'merchant.visit')).toBe(true);
  });

  it('does not come twice during one visit and returns after the configured gap', () => {
    const state = newRun(7n);
    const first = untilVisit(state);
    const [visit] = state.merchant.visits;
    state.tick = first + 1;
    merchantSol(state);
    expect(state.merchant.visits).toHaveLength(1);
    const end = visit?.tickEnd ?? 0;
    let second = -1;
    for (let sol = end + 1; sol < end + 40 && second < 0; sol++) {
      state.tick = sol;
      merchantSol(state);
      if (state.merchant.visits.length === 2) second = sol;
    }
    expect(second - end).toBeGreaterThanOrEqual(rules.interval_min);
    expect(second - end).toBeLessThanOrEqual(rules.interval_max);
  });

  it('is repeatable for a seed', () => {
    const run = () => {
      const state = newRun(7n);
      untilVisit(state);
      return [state.merchant.visits, state.cantina.offers];
    };
    expect(run()).toEqual(run());
  });

  it('lays out his lots as merchant offers: organics for sale within the reserve, optionally one to buy', () => {
    const state = newRun(7n);
    state.resources.organics = 5000;
    untilVisit(state);
    const offers = state.cantina.offers.filter((o) => o.fromMerchant);
    const lots = offers.filter((o) => o.giveResourceId === rules.commodity.sell_resource_id);
    expect(lots.length).toBeGreaterThanOrEqual(rules.commodity.sell_lot_count_min);
    expect(lots.length).toBeLessThanOrEqual(rules.commodity.sell_lot_count_max);
    for (const lot of lots) {
      expect(lot.giveAmount).toBeGreaterThanOrEqual(rules.commodity.sell_lot_size_min);
      expect(lot.giveAmount).toBeLessThanOrEqual(rules.commodity.sell_lot_size_max);
      expect(lot.getAmount).toBe(lot.giveAmount * rules.commodity.sell_price_per_unit);
      expect(lot.expiresTick).toBe((state.merchant.visits.at(-1)?.tickEnd ?? 0) + 1);
    }
  });

  it('sells no organics when the food reserve would be touched', () => {
    const state = newRun(7n);
    state.resources.organics = 0;
    untilVisit(state);
    const lots = state.cantina.offers.filter(
      (o) => o.fromMerchant && o.giveResourceId === rules.commodity.sell_resource_id,
    );
    expect(lots).toEqual([]);
  });

  it('openMerchant marks the latest visit as seen', () => {
    const state = newRun(7n);
    openMerchant(state);
    untilVisit(state);
    openMerchant(state);
    expect(state.merchant.visits.at(-1)?.visited).toBe(true);
  });
});

describe('buying from Corvan', () => {
  function visiting() {
    const state = newRun(7n);
    const sol = untilVisit(state);
    state.tick = sol;
    state.resources.credits = 5000;
    const items = state.merchant.visits[0]?.items ?? [];
    return { state, sol, items };
  }

  it('refuses unknown items, sold items, the wrong Sol and an empty purse', () => {
    const { state, sol, items } = visiting();
    const first = items[0];
    if (!first) throw new Error('no items');
    expect(
      refusal(() => {
        buyItem(state, sol, 'nothing');
      }),
    ).toBe('merchant_item_not_found');
    expect(
      refusal(() => {
        buyItem(state, sol + 99, first.type);
      }),
    ).toBe('merchant_item_not_found');
    state.tick = sol + rules.duration_ticks;
    expect(
      refusal(() => {
        buyItem(state, sol, first.type);
      }),
    ).toBe('merchant_visit_over');
    state.tick = sol;
    state.resources.credits = first.cost - 1;
    expect(
      refusal(() => {
        buyItem(state, sol, first.type);
      }),
    ).toBe('insufficient_credits');
    state.resources.credits = 5000;
    buyItem(state, sol, first.type);
    expect(
      refusal(() => {
        buyItem(state, sol, first.type);
      }),
    ).toBe('merchant_item_sold');
  });

  it('charges the price and logs the purchase', () => {
    const { state, sol, items } = visiting();
    const first = items[0];
    if (!first) throw new Error('no items');
    buyItem(state, sol, first.type);
    expect(state.resources.credits).toBe(5000 - first.cost);
    expect(first.sold).toBe(true);
    expect(state.events.at(-1)).toMatchObject({
      event: 'trade.merchant_purchase',
      params: { item: first.type, cost: first.cost },
    });
  });

  it('a trading post of tier 2 lowers the price', () => {
    const { state, sol, items } = visiting();
    const first = items[0];
    if (!first) throw new Error('no items');
    build(state, TRADING_POST, 2);
    buyItem(state, sol, first.type);
    expect(5000 - state.resources.credits).toBeLessThan(first.cost);
  });

  it('every item has its effect', () => {
    const effects: Record<string, (state: GameState, before: GameState) => void> = {
      ap_flex: (state, before) => {
        expect(state.apUsed.amount).toBe(before.apUsed.amount - rules.items.ap_flex.ap_amount);
      },
      ap_targeted: (state, before) => {
        expect(state.apUsed.amount).toBe(before.apUsed.amount - rules.items.ap_targeted.ap_amount);
      },
      information: (state) => {
        expect(state.tiles.every((t) => t.isExplored)).toBe(true);
      },
      repair_kit: (state, before) => {
        expect(before.buildings[0]?.statusPoints).toBe(5);
        expect(state.buildings[0]?.statusPoints).toBeGreaterThan(5);
        expect(state.buildings[1]?.statusPoints).toBe(20);
      },
      trust_boost: (state) => {
        expect(state.trustEvents.at(-1)).toEqual({ tick: state.tick + 1, type: 'merchant_trust_boost' });
      },
    };
    for (const type of Object.keys(effects)) {
      const state = newRun(7n);
      untilVisit(state);
      state.resources.credits = 9999;
      const visit = state.merchant.visits[0];
      if (!visit) throw new Error('no visit');
      visit.items = [{ type, cost: 1, sold: false }];
      for (const b of state.buildings) b.statusPoints = 20;
      const worn = state.buildings[0];
      if (worn) worn.statusPoints = 5;
      const before = structuredClone(state);
      buyItem(state, visit.tickStart, type);
      effects[type]?.(state, before);
    }
  });
});
