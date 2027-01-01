// Actions the bot has to weigh: stipend, haggling and the delayed import.
import { describe, expect, it } from 'vitest';
import {
  cantinaCircle,
  delayedImport,
  findFlight,
  haggle,
  homeChannelWanted,
  investFind,
  mayTrade,
  needsHousing,
  outgrowsOwnHarvest,
  rules,
  stipendTier,
  storyGuest,
  trustBuilding,
} from '../bot/legacy.ts';
import { playSol } from '../bot/loop.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';
import * as w from '../bot/world.ts';
import { config } from '../src/data.ts';
import { storyFigure } from '../src/rules/cantina.ts';
import { placementCost } from '../src/rules/economy.ts';
import { BAR, BIO_FACILITY, COMMAND_CENTER, HANGAR, HOUSING, UPLINK_STATION } from '../src/rules/ids.ts';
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

describe('compounds for the hospital and the security hub', () => {
  const cost = config.buildings.infirmary.build_cost[4];

  /** An established colony with room, Regolith and food, but no trust building yet. */
  const settled = async (task: string, compounds: number, profile = 'focus') => {
    const bot = await colony(task, profile);
    const { state } = bot;
    build(state, BAR, 3);
    build(state, BIO_FACILITY, 3);
    for (const b of state.buildings) if (b.buildingId === COMMAND_CENTER) b.level = 5;
    for (const t of state.tiles) t.isExplored = true;
    Object.assign(state.resources, { regolith: 2000, organics: 1000, compounds, supply: 100 });
    await bot.persist();
    return bot;
  };
  const stand = (bot: BotSession, ids: number[]) => {
    const { state } = bot;
    for (const id of ids) {
      build(state, id, 1);
      const spot = state.tiles.find((t) => t.isColonyZone && !w.occupied(bot, t));
      const row = state.buildings.at(-1);
      if (spot && row) Object.assign(row, { tileX: spot.q, tileY: spot.r });
    }
  };
  const offer = (bot: BotSession, rollKey: number, giveResourceId: number, getResourceId: number) =>
    bot.state.cantina.offers.push({
      rollKey,
      fromMerchant: true,
      giveResourceId,
      giveAmount: 10,
      getResourceId,
      getAmount: 10,
      expiresTick: bot.state.tick + 5,
      accepted: false,
      negotiated: true,
    });

  it('are not sold by a player who plans ahead, until both stand', async () => {
    const sells = async (profile: string, standing: number[] = []) => {
      const bot = await settled('task_trade_volume', 20, profile);
      stand(bot, standing);
      bot.state.cantina.offers = [];
      offer(bot, 1, 4, 1);
      return mayTrade(bot).map((o) => o.rollKey);
    };
    const { infirmary, securityHub } = config.buildings;
    expect(await sells('focus')).toEqual([]);
    expect(await sells('default', [securityHub.id])).toEqual([]);
    expect(await sells('focus', [securityHub.id, infirmary.id])).toEqual([1]);
    expect(await sells('aimless')).toEqual([1]);
  });

  it('are the first thing such a player trades for', async () => {
    const first = async (profile: string) => {
      const bot = await settled('task_trade_volume', 0, profile);
      bot.state.cantina.offers = [];
      offer(bot, 1, 3, 1);
      offer(bot, 2, 3, 4);
      return mayTrade(bot)[0]?.rollKey;
    };
    expect(await first('focus')).toBe(2);
    expect(await first('aimless')).toBe(1);
  });

  it('go to the hospital and the security hub before the temple', async () => {
    const { infirmary, securityHub, temple } = config.buildings;
    const built = async (compounds: number, standing: number[] = []) => {
      const bot = await settled('task_colony_prosperity', compounds);
      stand(bot, standing);
      return (await trustBuilding(bot))?.building.building_id;
    };
    // The temple costs no more, but what softens a crisis comes first.
    expect(temple.build_cost[4]).toBeLessThanOrEqual(cost);
    expect([infirmary.id, securityHub.id]).toContain(await built(cost));
    expect(await built(15, [infirmary.id, securityHub.id])).toBe(temple.id);
  });

  it('are spent before all focus buildings stand, but not imported that early', async () => {
    const wants = async (name: string, compounds: number, paths: number[]) => {
      const bot = await settled('task_trade_volume', compounds, 'default');
      build(bot.state, UPLINK_STATION, 1);
      stand(bot, paths);
      await bot.persist();
      return (
        (await rules(bot.profile)
          .find((r) => r.name === name)
          ?.when(bot)) ?? null
      );
    };
    expect(await wants('place_knowledge_building', cost, [BAR])).not.toBeNull();
    expect(await wants('import_compounds_for_building', 0, [BAR])).toBeNull();
    expect(await wants('import_compounds_for_building', 0, w.PATH_IDS)).not.toBeNull();
  });

  it('go where the play style wants them first, and the rest waits', async () => {
    const { infirmary, securityHub, temple, monument, tradingPost } = config.buildings;
    const placed = async (style: string, standing: number[], compounds = 30) => {
      const bot = await settled('task_colony_prosperity', compounds, `focus${style}`);
      for (const t of bot.state.tiles) t.isColonyZone = true;
      stand(bot, standing);
      await bot.persist();
      const when = (name: string) =>
        rules(bot.profile)
          .find((r) => r.name === name)
          ?.when(bot);
      const knowledge = await when('place_knowledge_building');
      const any = await when('place_building');
      const extra = (any as { building: { building_id: number } } | null)?.building.building_id ?? 0;
      return {
        first: (knowledge as { buildingId: number } | null)?.buildingId ?? null,
        trust: (await trustBuilding(bot))?.building.building_id ?? null,
        other: placementCost(extra || HOUSING).compounds > 0 ? extra : null,
      };
    };
    const crisis = [securityHub.id, infirmary.id];
    const all = w.PATH_IDS;
    expect((await placed('', all)).first).toBe(securityHub.id);
    expect(await placed('+none', all)).toEqual({ first: null, trust: null, other: null });
    expect((await placed('+trade', all)).first).toBe(tradingPost.id);
    expect((await placed('+trade', all)).trust).toBeNull();
    expect((await placed('+trade', [...all, tradingPost.id])).first).toBe(securityHub.id);
    expect((await placed('+trust', all)).first).toBe(temple.id);
    expect((await placed('+trust', [...all, temple.id])).first).toBe(monument.id);
    expect((await placed('+trust', [...all, temple.id, monument.id])).first).toBe(securityHub.id);
    expect(await placed('+late', [BAR])).toEqual({ first: null, trust: null, other: null });
    expect((await placed('+late', all)).first).toBe(securityHub.id);
    expect((await placed('+late', [...all, ...crisis])).trust).toBe(temple.id);
  });

  it('are kept while the play style still waits for its building, and sold by one that builds none', async () => {
    const sells = async (style: string, standing: number[] = []) => {
      const bot = await settled('task_trade_volume', 20, `default${style}`);
      stand(bot, standing);
      bot.state.cantina.offers = [];
      offer(bot, 1, 4, 1);
      return mayTrade(bot).length > 0;
    };
    expect(await sells('+late', [BAR])).toBe(false);
    expect(await sells('+trade')).toBe(false);
    expect(await sells('+none')).toBe(true);
  });

  it('pay for a trading post that the bot also finishes', async () => {
    const bot = await settled('task_trade_volume', 25, 'focus+trade');
    stand(bot, w.PATH_IDS);
    await bot.persist();
    for (let i = 0; i < 6; i++) {
      await playSol(bot, utilityRules(bot));
      await bot.nextSol();
    }
    const post = bot.state.buildings.find((b) => b.buildingId === config.buildings.tradingPost.id);
    expect(post?.level ?? 0).toBeGreaterThan(0);
  });

  it('call for housing as soon as only colonists are missing', async () => {
    const short = async (compounds: number, supply: number, profile = 'focus') => {
      const bot = await settled('task_trade_volume', compounds, profile);
      bot.state.resources.supply += supply - w.supplyFree(bot);
      return needsHousing(bot);
    };
    expect(await short(cost, 5)).toBe(true);
    expect(await short(cost, 10)).toBe(false);
    expect(await short(cost - 1, 5)).toBe(false);
    expect(await short(cost - 1, 2)).toBe(true);
    expect(await short(cost, 5, 'aimless')).toBe(false);
  });

  it('make the bot finish a housing site before it opens another one', async () => {
    const bot = await settled('task_trade_volume', cost);
    const { state } = bot;
    state.resources.supply += 5 - w.supplyFree(bot);
    const housing = () => state.buildings.filter((b) => b.buildingId === HOUSING);
    const [first] = housing();
    if (!first) throw new Error('no housing');
    const spot = w.freeZoneTile(bot);
    state.buildings.push({ ...first, instanceId: 9, level: 0, apSpent: 0, tileX: spot?.q ?? 0, tileY: spot?.r ?? 0 });
    expect(needsHousing(bot)).toBe(false);
    await bot.persist();
    await playSol(bot, utilityRules(bot));
    const site = bot.state.buildings.find((b) => b.buildingId === HOUSING && b.instanceId === 9);
    expect((site?.level ?? 0) + (site?.apSpent ?? 0)).toBeGreaterThan(0);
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

describe('the crates of the supply drop', () => {
  it('are fetched before any other find, by hand and by drone', async () => {
    const bot = await colony(null);
    const { state } = bot;
    state.resources.organics = 1000;
    const [large, crate] = state.tiles.filter((t) => t.tileType === 'terrain_empty' && !t.isColonyZone);
    if (!large || !crate) throw new Error('no tiles');
    Object.assign(large, { eventType: 'find_large', isExplored: true, isDeepScanned: true });
    Object.assign(crate, { eventType: 'find_crate', isExplored: true, isDeepScanned: true });
    expect(investFind(bot)).toBe(crate);
    build(state, HANGAR, 1);
    const ship = { id: 1, shipId: config.ships.drone.id, bay: 1, state: 'docked' as const, statusPoints: 20 };
    state.ships = [{ ...state.ships[0], ...ship } as GameState['ships'][number]];
    expect(findFlight(bot)).toMatchObject({ q: crate.q, r: crate.r });
  });

  it('are scanned and fetched by a planning player before the command center grows', async () => {
    const order = async (profile: string) => {
      const bot = await colony(null, profile);
      const { state } = bot;
      state.resources.organics = 1000;
      const crate = state.tiles.find((t) => t.tileType === 'terrain_empty' && !t.isColonyZone);
      if (!crate) throw new Error('no tile');
      Object.assign(crate, { eventType: 'find_crate', isExplored: true, isDeepScanned: false });
      const list = rules(bot.profile);
      const next = async () => {
        const upTo = list.slice(
          0,
          list.findIndex((r) => r.name === 'invest_cc'),
        );
        for (const r of upTo.filter((x) => ['deep_scan_signal_tile', 'invest_find'].includes(x.name)))
          if (await r.when(bot)) return r.name;
        return null;
      };
      const first = await next();
      crate.isDeepScanned = true;
      return [first, await next()];
    };
    expect(await order('default')).toEqual(['deep_scan_signal_tile', 'invest_find']);
    expect(await order('aimless')).toEqual([null, null]);
  });
});

describe('the circle of friends', () => {
  const talks = async (profile: string, first = 'task_cantina_circle', firstDone = false) => {
    const bot = await colony('task_cantina_circle', profile);
    const { state } = bot;
    build(state, BAR, 1);
    state.apUsed.amount = 0;
    const [card] = state.run.objectives;
    if (card && first !== card.taskKey)
      state.run.objectives = [{ ...card, taskKey: first, completedAt: firstDone ? 20 : null }, card];
    state.run.phase2StartTick = 0;
    state.tick = 30;
    return cantinaCircle(bot) !== null;
  };

  it('is worked on like every other card: always by focus, by default only one card at a time', async () => {
    expect(await talks('focus')).toBe(true);
    expect(await talks('focus', 'task_trade_volume')).toBe(true);
    expect(await talks('default')).toBe(true);
    expect(await talks('default', 'task_trade_volume')).toBe(false);
    // The next card moves up once the first is fulfilled (owner 2026-12-31).
    expect(await talks('default', 'task_trade_volume', true)).toBe(true);
    expect(await talks('aimless')).toBe(false);
  });
});

describe('a story guest', () => {
  it('is met first, then asked once a Sol until it has helped', async () => {
    const bot = await colony(null, 'aimless');
    const { state } = bot;
    build(state, BAR, 1);
    do state.tick++;
    while (storyFigure(state) !== 'founder');
    state.cantina.cast = { tick: state.tick, size: 1, figures: ['story_founder'] };
    expect(await storyGuest(bot)).toEqual({ slug: 'founder', talkFirst: true });
    state.cantina.relationships = [{ character: 'founder', level: 1, apSpent: 0 }];
    expect(await storyGuest(bot)).toEqual({ slug: 'founder', talkFirst: false });
    state.cantina.story.asked = { tick: state.tick, helped: false };
    expect(await storyGuest(bot)).toBeNull();
    state.cantina.story.asked = null;
    state.cantina.story.helped = ['founder'];
    expect(await storyGuest(bot)).toBeNull();
  });
});

describe('the home channel', () => {
  const wanted = async (profile: string, missing: number, credits = 5000) => {
    const bot = await colony(null, profile);
    const { state } = bot;
    build(state, UPLINK_STATION, 1);
    state.resources.credits = credits;
    // Their upkeep is more than the subsidy alone pays.
    state.advisors = [35, 36, 89, 92].map((id) => ({
      personellId: id,
      rank: 3,
      activeTicks: 0,
      lockedUntilTick: null,
    }));
    state.resources.organics = 5000;
    // Trust that lies `missing` points below content with the next Sol.
    const { base } = config.game.trust;
    config.game.trust.base += 60 - missing - nextTrust(state);
    const answer = homeChannelWanted(bot);
    config.game.trust.base = base;
    return answer;
  };

  it('is opened by a planning player when it lifts the colony to content', async () => {
    expect(await wanted('default', 2)).toBe(true);
    expect(await wanted('focus', 2)).toBe(true);
    expect(await wanted('aimless', 2)).toBeNull();
  });

  it('is not opened when it is not needed, not enough or not affordable', async () => {
    expect(await wanted('focus', 0)).toBeNull();
    expect(await wanted('focus', 6)).toBeNull();
    expect(await wanted('focus', 2, 0)).toBeNull();
  });
});
