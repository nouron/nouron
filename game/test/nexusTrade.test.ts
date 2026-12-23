import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { advisorId } from '../src/rules/ap.ts';
import { TRADING_POST, UPLINK_STATION } from '../src/rules/ids.ts';
import { deliver, repay } from '../src/rules/nexus.ts';
import { newRun } from '../src/rules/newRun.ts';
import {
  applyToAmount,
  applyToPrice,
  consulRank,
  importCompounds,
  importDelayed,
  nexusImportDeliveries,
  tradeAdvantage,
  unitPrice,
} from '../src/rules/trade.ts';
import { build, hire, openTask } from './stateHelpers.ts';

const fresh = () => newRun(7n);
const refusal = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};

describe('trade advantage', () => {
  it('is zero for a colony without trader, trading post or trade knowledge', () => {
    for (const channel of ['bar', 'merchant', 'nexus'] as const) expect(tradeAdvantage(fresh(), channel)).toBe(0);
  });

  it('adds the trader discount on the cantina channel only, and not while the trader is locked', () => {
    const state = fresh();
    hire(state, advisorId('trader'), 2);
    expect(consulRank(state)).toBe(2);
    expect(tradeAdvantage(state, 'bar')).toBe(Math.round((config.game.bar.trader_discount[2] ?? 0) * 10000));
    expect(tradeAdvantage(state, 'merchant')).toBe(0);
    const [trader] = state.advisors;
    if (trader) trader.lockedUntilTick = 99;
    expect(consulRank(state)).toBe(0);
    expect(tradeAdvantage(state, 'bar')).toBe(0);
  });

  it('opens the trading post discount tier by tier: cantina 1, merchant 2, uplink 3', () => {
    const bonus = Math.round(config.buildings.tradingPost.merchant_price_bonus * 10000);
    const state = fresh();
    build(state, TRADING_POST, 1);
    expect([tradeAdvantage(state, 'bar'), tradeAdvantage(state, 'merchant'), tradeAdvantage(state, 'nexus')]).toEqual([
      bonus,
      0,
      0,
    ]);
    build(state, TRADING_POST, 3);
    expect(tradeAdvantage(state, 'nexus')).toBe(bonus);
  });

  it('stops at the silent cap of the channel', () => {
    const state = fresh();
    hire(state, advisorId('trader'), 3);
    build(state, TRADING_POST, 3);
    for (const channel of ['bar', 'merchant', 'nexus'] as const)
      expect(tradeAdvantage(state, channel)).toBeLessThanOrEqual(
        Math.round(config.game.bar.trade_terms.silent_cap[channel] * 10000),
      );
  });

  it('gives more goods and cheaper prices, rounding half up and never below 1 Credit', () => {
    expect(applyToAmount(10, 2500)).toBe(13);
    expect(applyToAmount(10, 0)).toBe(10);
    expect(applyToPrice(35, 1000)).toBe(32);
    expect(applyToPrice(1, 9000)).toBe(1);
    expect(applyToPrice(0, 5000)).toBe(0);
  });
});

describe('Nexus imports', () => {
  it('quotes the base price for every resource without a discount', () => {
    const state = fresh();
    expect(unitPrice(state, 3)).toBe(config.game.economy.delayed_import_price[3]);
    expect(unitPrice(state, 5)).toBe(config.game.economy.delayed_import_price[5]);
    expect(unitPrice(state, 4)).toBe(config.game.economy.compound_import_price);
  });

  it('refuses invalid amounts, a missing uplink and missing credits, in that order', () => {
    const state = fresh();
    expect(
      refusal(() => {
        importCompounds(state, 0);
      }),
    ).toBe('invalid_amount');
    expect(
      refusal(() => {
        importCompounds(state, 1.5);
      }),
    ).toBe('invalid_amount');
    expect(
      refusal(() => {
        importCompounds(state, 10000);
      }),
    ).toBe('invalid_amount');
    expect(
      refusal(() => {
        importCompounds(state, 1);
      }),
    ).toBe('uplink_required');
    build(state, UPLINK_STATION, 1);
    state.resources.credits = 10;
    expect(
      refusal(() => {
        importCompounds(state, 1);
      }),
    ).toBe('credit_limit');
    expect(
      refusal(() => {
        importDelayed(state, 4, 1);
      }),
    ).toBe('invalid_resource');
  });

  it('delivers compounds at once and charges the price', () => {
    const state = fresh();
    build(state, UPLINK_STATION, 1);
    const before = { ...state.resources };
    importCompounds(state, 3);
    expect(state.resources.compounds).toBe(before.compounds + 3);
    expect(state.resources.credits).toBe(before.credits - 3 * config.game.economy.compound_import_price);
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.compounds_imported',
      params: { amount: 3, cost: 3 * config.game.economy.compound_import_price },
    });
  });

  it('delivers regolith and organics later, faster with a higher uplink', () => {
    const slow = fresh();
    build(slow, UPLINK_STATION, 1);
    const { credits } = slow.resources;
    importDelayed(slow, 3, 10);
    expect(slow.events.at(-1)).toMatchObject({
      event: 'colony.nexus_import_requested',
      params: { resource_id: 3, amount: 10, cost: credits - slow.resources.credits, arrives: slow.tick + 5 },
    });
    expect(slow.nexusImports).toEqual([{ resourceId: 3, amount: 10, deliverAtTick: slow.tick + 5 }]);
    const fast = fresh();
    build(fast, UPLINK_STATION, 3);
    importDelayed(fast, 5, 4);
    expect(fast.nexusImports[0]?.deliverAtTick).toBe(fast.tick + 3);
    // Above the highest configured level the fastest delay stays.
    build(fast, UPLINK_STATION, 9);
    importDelayed(fast, 5, 1);
    expect(fast.nexusImports[1]?.deliverAtTick).toBe(fast.tick + 3);
  });

  it('puts due imports into stock on the Sol tick and keeps the others waiting', () => {
    const state = fresh();
    state.nexusImports = [
      { resourceId: 3, amount: 10, deliverAtTick: state.tick },
      { resourceId: 5, amount: 4, deliverAtTick: state.tick + 2 },
    ];
    const { regolith, organics } = state.resources;
    nexusImportDeliveries(state);
    expect(state.resources.regolith).toBe(regolith + 10);
    expect(state.resources.organics).toBe(organics);
    expect(state.nexusImports).toHaveLength(1);
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.nexus_import_delivered',
      params: { resource_id: 3, amount: 10 },
    });
  });
});

describe('Nexus tasks', () => {
  const task = config.game.run.tasks.task_nexus_delivery;

  it('delivery needs its task, an uplink, the goods and spacing between packets', () => {
    const state = fresh();
    expect(
      refusal(() => {
        deliver(state);
      }),
    ).toBe('delivery_not_active');
    openTask(state, 'task_nexus_delivery', 2);
    expect(
      refusal(() => {
        deliver(state);
      }),
    ).toBe('uplink_required');
    build(state, UPLINK_STATION, 1);
    state.resources.regolith = task.packet_regolith - 1;
    expect(
      refusal(() => {
        deliver(state);
      }),
    ).toBe('delivery_missing_goods');
    Object.assign(state.resources, { regolith: 500, organics: 500, compounds: 500 });
    deliver(state);
    expect(state.resources).toMatchObject({
      regolith: 500 - task.packet_regolith,
      organics: 500 - task.packet_organics,
      compounds: 500 - task.packet_compounds,
    });
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.nexus_delivery',
      params: { regolith: task.packet_regolith, organics: task.packet_organics, compounds: task.packet_compounds },
    });
    expect(
      refusal(() => {
        deliver(state);
      }),
    ).toBe('delivery_too_early');
    state.tick += task.interval;
    deliver(state);
    // Both packets are made: the task is done.
    state.tick += task.interval;
    expect(
      refusal(() => {
        deliver(state);
      }),
    ).toBe('delivery_not_active');
  });

  it('repayment takes the instalment and lowers the debt to the plan', () => {
    const { rate, interval } = config.game.run.tasks.task_nexus_repayment;
    const state = fresh();
    expect(
      refusal(() => {
        repay(state);
      }),
    ).toBe('repayment_not_active');
    openTask(state, 'task_nexus_repayment', 3);
    build(state, UPLINK_STATION, 1);
    state.resources.credits = rate - 1;
    expect(
      refusal(() => {
        repay(state);
      }),
    ).toBe('repayment_no_credits');
    state.resources.credits = 5000;
    repay(state);
    expect(state.resources.credits).toBe(5000 - rate);
    expect(state.events.at(-1)).toMatchObject({ event: 'colony.nexus_repayment', params: { cost: rate } });
    expect(state.run.nexusDebt).toBe(config.game.run.start_loan - rate);
    expect(
      refusal(() => {
        repay(state);
      }),
    ).toBe('repayment_too_early');
    state.tick += interval;
    repay(state);
    expect(state.run.nexusDebt).toBe(config.game.run.start_loan - 2 * rate);
  });

  it('repayment also asks for debt that was added on top of the plan', () => {
    const { rate } = config.game.run.tasks.task_nexus_repayment;
    const state = fresh();
    openTask(state, 'task_nexus_repayment', 3);
    build(state, UPLINK_STATION, 1);
    state.run.nexusDebt += 400;
    state.resources.credits = 5000;
    repay(state);
    expect(state.resources.credits).toBe(5000 - rate - 400);
    expect(state.run.nexusDebt).toBe(config.game.run.start_loan - rate);
  });
});
