// Actions the bot has to weigh: stipend, haggling and the delayed import.
import { describe, expect, it } from 'vitest';
import { delayedImport, findFlight, haggle, investFind, outgrowsOwnHarvest, stipendTier } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import * as w from '../bot/world.ts';
import { config } from '../src/data.ts';
import { BAR, BIO_FACILITY, HANGAR, UPLINK_STATION } from '../src/rules/ids.ts';
import { nextTrust, organicsBalance } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';

async function colony(task: string | null, profile = 'focus') {
  const bot = await BotSession.boot(8, namedProfile(profile, 'cantina', 'utility'));
  const { state } = bot;
  state.run.phase = 2;
  state.run.objectives = task ? [{ taskKey: task, target: 12, current: 0, streak: 0, best: 0, completedAt: null }] : [];
  state.resources.credits = 5000;
  return bot;
}

/** Puts a building of this level somewhere into the colony. */
function build(state: GameState, buildingId: number, level: number) {
  const [first] = state.buildings;
  if (!first) throw new Error('no building');
  state.buildings = state.buildings.filter((b) => b.buildingId !== buildingId);
  state.buildings.push({ ...first, buildingId, instanceId: 1, level, statusPoints: 20 });
}

describe('the stipend', () => {
  const min = config.game.trust.bands.find((b) => b.key === 'content')?.min ?? 0;
  /** Trust of the next Sol, moved to `gap` below the band by events. */
  const below = async (gap: number, task: string | null = 'task_colony_prosperity', profile = 'focus') => {
    const bot = await colony(task, profile);
    const { state } = bot;
    // Every Sol of the temple counts the same, so a few of them move the trust up to the band.
    state.resources.organics = 100000;
    const missing = min - gap - nextTrust(state);
    const temple = config.buildings.temple;
    build(state, temple.id, 1);
    const perLevel = nextTrust(state) - (min - gap - missing);
    const row = state.buildings.at(-1);
    if (row) row.level = missing / perLevel;
    expect(nextTrust(state)).toBe(min - gap);
    return bot;
  };

  it('closes a small gap to the band the objective asks for, as cheaply as possible', async () => {
    expect(stipendTier(await below(1))).toBe('small');
    expect(stipendTier(await below(2))).toBe('medium');
    expect(stipendTier(await below(3))).toBe('large');
  });

  it('is not paid when it does not help', async () => {
    expect(stipendTier(await below(0))).toBeNull();
    expect(stipendTier(await below(4))).toBeNull();
    expect(stipendTier(await below(1, 'task_trade_volume'))).toBeNull();
    expect(stipendTier(await below(1, 'task_colony_prosperity', 'aimless'))).toBeNull();
    const poor = await below(1);
    poor.state.resources.credits = 100;
    expect(stipendTier(poor)).toBeNull();
    const debtor = await below(1);
    debtor.state.resources.credits = 1000;
    expect(stipendTier(debtor)).toBe('small');
    const [card] = debtor.state.run.objectives;
    if (card) debtor.state.run.objectives.push({ ...card, taskKey: 'task_nexus_repayment', target: 10 });
    expect(w.repaymentReserve(debtor, true)).toBeGreaterThan(400);
    expect(stipendTier(debtor)).toBeNull();
  });
});

describe('haggling', () => {
  const offer = async (get: number, consul: number) => {
    const bot = await colony(null);
    const { state } = bot;
    build(state, BAR, 3);
    state.advisors = consul
      ? [{ personellId: config.advisors.trader.id, rank: consul, unavailableUntilTick: null } as never]
      : [];
    state.resources.organics = 500;
    state.cantina.offers = [
      {
        rollKey: 1,
        giveResourceId: 5,
        giveAmount: 30,
        getResourceId: 4,
        getAmount: get,
        expiresTick: state.tick + 3,
        accepted: false,
        negotiated: false,
        fromMerchant: false,
      },
    ];
    state.cantina.cast = { tick: state.tick, size: 1, figures: ['offer_1'] };
    return bot;
  };

  // Thirty Organics are worth ten compounds.
  it('risks an offer that is hardly worth taking, but not a good one', async () => {
    expect((await haggle(await offer(10, 1)))?.rollKey).toBe(1);
    expect(await haggle(await offer(30, 1))).toBeNull();
  });

  it('needs a consul and happens once', async () => {
    expect(await haggle(await offer(10, 0))).toBeNull();
    const bot = await offer(10, 1);
    const [only] = bot.state.cantina.offers;
    if (only) only.negotiated = true;
    expect(await haggle(bot)).toBeNull();
  });
});

describe('a colony that wants prosperity', () => {
  it('does not grow beyond what it can feed', async () => {
    const bot = await colony('task_colony_prosperity');
    bot.state.buildings = bot.state.buildings.filter((b) => b.buildingId !== BIO_FACILITY);
    expect(outgrowsOwnHarvest(bot, BAR, 10)).toBe(true);
    for (const objective of bot.state.run.objectives) objective.taskKey = 'task_trade_volume';
    expect(outgrowsOwnHarvest(bot, BAR, 10)).toBe(false);
  });
});

describe('the delayed import', () => {
  it('orders food before the stock runs out', async () => {
    const bot = await colony(null);
    const { state } = bot;
    build(state, UPLINK_STATION, 1);
    state.buildings = state.buildings.filter((b) => b.buildingId !== 41);
    state.resources.organics = 0;
    const { harvest, need } = organicsBalance(state);
    expect(need).toBeGreaterThan(harvest);
    expect(delayedImport(bot)?.resource_id).toBe(5);
    state.resources.organics = 1000;
    expect(delayedImport(bot)).toBeNull();
    state.resources.organics = 0;
    state.resources.credits = 50;
    expect(delayedImport(bot)).toBeNull();
  });

  it('orders once, not again while the goods are on their way', async () => {
    const bot = await colony(null);
    const { state } = bot;
    build(state, UPLINK_STATION, 1);
    state.buildings = state.buildings.filter((b) => b.buildingId !== 41);
    state.resources.organics = 0;
    const order = delayedImport(bot);
    if (!order) throw new Error('no order');
    const { harvest, need } = organicsBalance(state);
    state.nexusImports.push({ resourceId: 5, amount: 6 * (need - harvest), deliverAtTick: state.tick + 3 });
    expect(delayedImport(bot)).toBeNull();
  });
});

describe('salvage', () => {
  it('counts the harvest towards the next meal, by hand and by ship', async () => {
    const bot = await colony(null);
    const { state } = bot;
    const tile = state.tiles.find((t) => t.eventType === 'find_large');
    Object.assign(tile ?? {}, { isExplored: true, isDeepScanned: true });
    build(state, BIO_FACILITY, 3);
    const { harvest, need } = organicsBalance(state);
    expect(harvest).toBeGreaterThan(need);
    const { organika } = config.game.finds;
    state.resources.organics = organika;
    expect(investFind(bot)).toBe(tile);
    state.resources.organics = organika - 1;
    expect(investFind(bot)).toBeNull();

    build(state, HANGAR, 1);
    state.ships.push({
      id: state.nextShipId++,
      shipId: config.ships.drone.id,
      bay: 0,
      state: 'docked',
      statusPoints: 20,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: null,
    });
    expect(findFlight(bot)).toBeNull();
    state.resources.organics = organika;
    expect(findFlight(bot)).toMatchObject({ bay: 0, q: tile?.q, r: tile?.r });

    // Without a farm the stock alone has to feed everybody.
    state.buildings = state.buildings.filter((b) => b.buildingId !== BIO_FACILITY);
    state.resources.organics = organicsBalance(state).need;
    expect(organicsBalance(state).need).toBeGreaterThan(0);
    expect(findFlight(bot)).toBeNull();
  });
});
