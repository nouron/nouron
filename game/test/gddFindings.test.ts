// Bugs found while checking the GDD against the code (2026-12-29) and the owner's decisions on them.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { findAction } from '../src/api/colony.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { resolveConcern } from '../src/rules/cantinaActions.ts';
import { hintList } from '../src/rules/hints.ts';
import {
  BAR,
  COMMAND_CENTER,
  HANGAR,
  HARVESTER,
  HOUSING,
  INFIRMARY,
  SCIENCELAB,
  SECURITY_HUB,
  TRADING_POST,
  UPLINK_STATION,
} from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { presentCharacters } from '../src/rules/presence.ts';
import { advanceRun } from '../src/rules/run.ts';
import { eventTrust, hungerTrust, organicsBalance, trustBreakdown } from '../src/rules/tick.ts';
import { tradeAdvantage } from '../src/rules/trade.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const AGRARDOME = 41;
const t = (key: string) => key;

function run(state: GameState, action: Action): GameState {
  const result = act(state, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function refusal(state: GameState, action: Action): string {
  const result = act(state, action);
  return result.ok ? 'accepted' : result.error;
}

function building(state: GameState, id: number) {
  const found = state.buildings.find((b) => b.buildingId === id);
  if (!found) throw new Error(`no building ${String(id)}`);
  return found;
}

const count = (state: GameState, event: string) => state.events.filter((e) => e.event === event).length;

/** A new run whose harvester stands on a deposit. */
function mining(): GameState {
  const state = newRun(7n);
  const deposit = state.tiles.find((x) => x.tileType.startsWith('regolith_') && x.isExplored);
  if (!deposit) throw new Error('no deposit');
  Object.assign(building(state, HARVESTER), { tileX: deposit.q, tileY: deposit.r });
  return state;
}

describe('a building without any condition left', () => {
  it('stays on level 1, broken, and says so once', () => {
    const state = mining();
    building(state, HARVESTER).statusPoints = 0.1;
    const broken = run(state, { type: 'endSol' });
    expect(building(broken, HARVESTER)).toMatchObject({ level: 1, statusPoints: 0 });
    expect(building(broken, HARVESTER).tileX).not.toBeNull();
    expect(count(broken, 'colony.building_broken')).toBe(1);
    expect(count(broken, 'techtree.level_down')).toBe(0);
    expect(count(run(broken, { type: 'endSol' }), 'colony.building_broken')).toBe(1);
  });

  it('still drops a level from level 2 up, in full condition', () => {
    const state = newRun(7n);
    build(state, HOUSING, 2);
    building(state, HOUSING).statusPoints = 0.1;
    expect(building(run(state, { type: 'endSol' }), HOUSING)).toMatchObject({ level: 1, statusPoints: 20 });
  });

  it('delivers nothing until it is repaired', () => {
    const state = mining();
    const sol = (s: GameState) => run(s, { type: 'endSol' }).resources.regolith - s.resources.regolith;
    expect(sol(state)).toBeGreaterThan(0);
    building(state, HARVESTER).statusPoints = 0;
    expect(sol(state)).toBe(0);
    expect(sol(run(state, { type: 'repair', buildingId: HARVESTER, instanceId: 1 }))).toBeGreaterThan(0);

    const farm = newRun(7n);
    build(farm, AGRARDOME, 1);
    const working = run(farm, { type: 'endSol' }).resources.organics;
    building(farm, AGRARDOME).statusPoints = 0;
    expect(run(farm, { type: 'endSol' }).resources.organics).toBeLessThan(working);
  });

  it('keeps the colonists of a broken habitat', () => {
    const state = newRun(7n);
    building(state, HOUSING).statusPoints = 0;
    expect(run(state, { type: 'endSol' }).resources.supply).toBe(state.resources.supply);
  });

  it('has to be repaired before it can be upgraded', () => {
    const state = newRun(7n);
    build(state, COMMAND_CENTER, 3);
    building(state, HOUSING).statusPoints = 0;
    const invest: Action = { type: 'invest', buildingId: HOUSING, instanceId: 1, ap: 1 };
    expect(refusal(state, invest)).toBe('building_broken');
    expect(refusal(run(state, { type: 'repair', buildingId: HOUSING, instanceId: 1 }), invest)).toBe('accepted');
  });
});

it('the harvester cannot be torn down', () => {
  expect(refusal(newRun(7n), { type: 'leveldown', buildingId: HARVESTER, instanceId: 1 })).toBe(
    'harvester_no_teardown',
  );
});

describe('hunger', () => {
  const hungry = (streak: number, unfed = 10): number => {
    const state = newRun(7n);
    state.hunger = { streak, unfed, need: 10 };
    return hungerTrust(state);
  };

  it('costs more trust with every Sol in a row, up to the share that goes hungry', () => {
    const { hunger_malus_per_sol: step, hunger_share_malus: share } = config.game.food;
    expect(hungry(1)).toBe(-step);
    expect(hungry(2)).toBe(-2 * step);
    expect(hungry(50)).toBe(-share);
    expect(hungry(50, 5)).toBe(-share / 2);
  });

  it('never ends the run without a warning before', () => {
    let state = newRun(7n);
    state.resources.organics = 0;
    build(state, SCIENCELAB, 1);
    let warned = false;
    while (state.run.status === 'active' && state.tick < 19) {
      state = run(state, { type: 'endSol' });
      if (state.run.status === 'active') warned ||= count(state, 'run.nexus_trust_critical') > 0;
    }
    expect(state.run.failReason).toBe('trust_collapse');
    expect(warned).toBe(true);
  });
});

describe('trust events count on the next Sol', () => {
  it('for a ship on Nexus credit', () => {
    const state = newRun(7n);
    build(state, COMMAND_CENTER, 2);
    build(state, HANGAR, 1);
    const ship = config.ships.drone.id;
    const after = run(state, { type: 'requestShip', shipId: ship, nexusCredit: true, consulAp: 0 });
    after.tick++;
    expect(trustBreakdown(after).nexus).toBeLessThan(0);
  });

  it("for Sorel's request", () => {
    const state = newRun(7n);
    state.cantina.concerns.push({ slug: 'preacher', createdTick: 0, expiresTick: 5, resolved: false });
    resolveConcern(state, 0, null);
    state.tick++;
    expect(eventTrust(state)).not.toBe(0);
  });
});

it('a full knowledge rises as soon as the command center allows it', () => {
  const state = newRun(7n);
  build(state, COMMAND_CENTER, 3);
  const { id, levelup_costs: costs } = config.knowledge.construction;
  state.knowledge.push({ researchId: id, level: 3, apSpent: costs[4], statusPoints: 20 });
  building(state, COMMAND_CENTER).apSpent = 99;
  state.resources.regolith = 9999;
  state.buildings.push({ ...building(state, HOUSING), buildingId: AGRARDOME, tileX: 1, tileY: 0 });
  const after = run(state, { type: 'invest', buildingId: COMMAND_CENTER, instanceId: 1, ap: 1 });
  expect(building(after, COMMAND_CENTER).level).toBe(4);
  expect(after.knowledge.find((k) => k.researchId === id)).toMatchObject({ level: 4, apSpent: 0 });
});

it('a data flight refuses a knowledge that cannot take the AP', () => {
  const state = newRun(7n);
  build(state, HANGAR, 1);
  state.resources.organics = 500;
  state.knowledge.push({ researchId: config.knowledge.cartography.id, level: 1, apSpent: 0, statusPoints: 20 });
  state.ships.push({
    id: 1,
    shipId: config.ships.drone.id,
    bay: 1,
    state: 'docked',
    statusPoints: 20,
    apSpent: 0,
    deliverAtTick: null,
    pendingUntilTick: null,
  });
  const fly = (researchId: number): Action => ({
    type: 'dispatch',
    bay: 1,
    missionKey: 'mission_data_sweep',
    difficulty: 'normal',
    researchId,
  });
  expect(refusal(state, fly(config.knowledge.health.id))).toBe('knowledge_not_selectable');
  expect(refusal(state, fly(config.knowledge.cartography.id))).toBe('accepted');
});

describe('hints', () => {
  const spend = (state: GameState) => hintList(state, t).find((h) => h.key === 'hint_spend_remaining_ap')?.textKey;

  it('name the lab only while a knowledge still takes AP today', () => {
    const state = newRun(7n);
    build(state, SCIENCELAB, 1);
    expect(spend(state)).toContain('research');
    for (const { id } of Object.values(config.knowledge)) {
      state.dailyAp[`knowledge:${String(id)}`] = { tick: state.tick, spent: 9 };
    }
    expect(spend(state)).not.toContain('research');
  });

  it('point at the uplink station once it can be built', () => {
    const state = newRun(7n);
    const uplink = () => hintList(state, t).some((h) => h.key === 'hint_uplink');
    expect(uplink()).toBe(false);
    build(state, COMMAND_CENTER, 2);
    expect(uplink()).toBe(true);
    build(state, UPLINK_STATION, 1);
    Object.assign(building(state, UPLINK_STATION), { tileX: 1, tileY: 0 });
    expect(uplink()).toBe(false);
  });
});

it('the warning threshold catches every step of the hunger penalty', () => {
  const { trust_warning: warning, trust_fail_threshold: fail } = config.game.run;
  expect(warning.nexus_warning - config.game.food.hunger_malus_per_sol).toBeGreaterThanOrEqual(fail);
  const state = newRun(7n);
  state.resources.trust = warning.nexus_warning - 1;
  advanceRun(state);
  expect(count(state, 'run.nexus_trust_critical')).toBe(1);
});

function apiOf(state: GameState) {
  const run = { id: 1, state, name: 'T', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
  return createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 'x' }, routes);
}

it('an advisor whose building is gone keeps a slot and can be dismissed', async () => {
  const state = newRun(7n);
  build(state, COMMAND_CENTER, 2);
  const { id } = config.advisors.scientist;
  hire(state, id, 1);
  const api = apiOf(state);
  const slots = async () =>
    ((await api.handle('GET', '/advisors')).body as { slots: { personell_id: number | null; state: string }[] }).slots;
  expect((await slots()).find((s) => s.personell_id === id)?.state).toBe('active');
  await api.handle('DELETE', `/advisors/${String(id)}`);
  expect((await slots()).some((s) => s.personell_id === id)).toBe(false);
});

describe('a broken lab, hangar or cantina stands still (owner 2026-12-29)', () => {
  const broken = (id: number): GameState => {
    const state = newRun(7n);
    state.tick = 30;
    state.run.phase = 2;
    state.resources.credits = 9999;
    state.resources.organics = 500;
    build(state, id, 1);
    building(state, id).statusPoints = 0;
    state.resources.trust = trustBreakdown(state).total; // homesickness up to this Sol
    return state;
  };
  const repaired = (state: GameState, id: number) => run(state, { type: 'repair', buildingId: id, instanceId: 1 });

  it('the lab shows no exact numbers', async () => {
    const state = broken(SCIENCELAB);
    const lab = async (s: GameState) => (await apiOf(s).handle('GET', '/techtree')).body;
    const trust = async (s: GameState) =>
      (await apiOf(s).handle('GET', '/shell')).body as { trust: { sources: object[] } };
    expect(await lab(state)).toMatchObject({ preview: true, lab_broken: true });
    expect((await trust(state)).trust.sources[0]).not.toHaveProperty('value');
    const after = repaired(state, SCIENCELAB);
    expect(await lab(after)).toMatchObject({ preview: false, lab_broken: false });
    expect((await trust(after)).trust.sources[0]).toHaveProperty('value');
  });

  it('the hangar starts, orders, repairs and trains nothing, but ships come home', async () => {
    const state = broken(HANGAR);
    const ship = { id: 1, shipId: config.ships.drone.id, statusPoints: 10, apSpent: 0, deliverAtTick: null };
    state.ships.push({ ...ship, bay: 1, state: 'docked', pendingUntilTick: null });
    const [family = ''] = Object.keys(config.path_depth.families);
    const actions: Action[] = [
      { type: 'dispatch', bay: 1, missionKey: 'mission_data_sweep', difficulty: 'normal', researchId: 90 },
      { type: 'requestShip', shipId: ship.shipId, nexusCredit: false, consulAp: 0 },
      { type: 'repairShip', bay: 1 },
      { type: 'train', family, ap: 1 },
    ];
    for (const action of actions) expect(refusal(state, action)).toBe('building_broken');
    for (const action of actions) expect(refusal(repaired(state, HANGAR), action)).not.toBe('building_broken');
    expect((await apiOf(state).handle('GET', '/hangar')).body).toMatchObject({ broken: true });
    const res = await apiOf(state).handle('POST', '/colony/hangar/1/repair');
    expect(res.body).toMatchObject({ error: 'building_broken', message: 'colony.error_building_broken' });

    const flying = repaired(state, HANGAR);
    flying.knowledge.push({ researchId: config.knowledge.cartography.id, level: 1, apSpent: 0, statusPoints: 20 });
    flying.ships = [{ ...ship, statusPoints: 20, bay: 1, state: 'docked', pendingUntilTick: null }];
    const away = run(flying, { ...actions[0], researchId: config.knowledge.cartography.id } as Action);
    building(away, HANGAR).statusPoints = 0;
    expect(refusal(away, { type: 'recall', bay: 1 })).toBe('accepted');
    let home = away;
    while (home.missions.some((m) => m.state === 'active')) home = run(home, { type: 'endSol' });
    expect(home.ships[0]?.state).toBe('docked');
  });

  it('no flight to a find is offered from a broken hangar', () => {
    const state = broken(HANGAR);
    state.ships.push({
      id: 1,
      shipId: config.ships.drone.id,
      bay: 1,
      state: 'docked',
      statusPoints: 20,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: null,
    });
    const tile = state.tiles.find((x) => !x.isColonyZone);
    if (!tile) throw new Error('no tile');
    Object.assign(tile, { isExplored: true, isDeepScanned: true, eventType: 'find_small' });
    const flight = (s: GameState) => findAction(s, tile, 'find_small').action;
    expect(flight(state)).not.toBe('flight');
    expect(flight(repaired(state, HANGAR))).toBe('flight');
  });

  it('nobody sits in the cantina, nobody new comes and nothing is traded', async () => {
    let later = broken(BAR);
    for (let sol = 0; sol < 12; sol++) {
      Object.assign(later.resources, { organics: 500, trust: 80 });
      later = run(later, { type: 'endSol' });
      building(later, BAR).statusPoints = 0;
    }
    expect(later.cantina.offers).toEqual([]);
    expect(later.merchant.visits).toEqual([]);
    expect(presentCharacters(later)).toEqual([]);
    const refused: Action[] = [
      { type: 'converse', character: 'bartender', ap: 1 },
      { type: 'talkToBartender', knowledgeId: 90 },
      { type: 'acceptOffer', offer: 1 },
      { type: 'openMerchant' },
    ];
    for (const action of refused) expect(refusal(later, action)).toBe('building_broken');
    expect((await apiOf(later).handle('GET', '/cantina')).body).toMatchObject({ broken: true });
    expect(presentCharacters(repaired(later, BAR))).toContain('bartender');
  });
});

describe('a broken building does not work until it is repaired (owner 2026-12-29)', () => {
  const broken = (id: number): GameState => {
    const state = newRun(7n);
    Object.assign(state.resources, { credits: 9999, organics: 500, regolith: 500, compounds: 500 });
    build(state, id, 1);
    building(state, id).statusPoints = 0;
    return state;
  };
  const repaired = (state: GameState, id: number) => run(state, { type: 'repair', buildingId: id, instanceId: 1 });
  const get = async (state: GameState, path: string) => (await apiOf(state).handle('GET', path)).body;

  it('the agrardome gives no agronomy bonus either, and the display agrees', async () => {
    const state = broken(AGRARDOME);
    state.knowledge.push({ researchId: config.knowledge.agronomy.id, level: 3, apSpent: 0, statusPoints: 20 });
    const grown = (s: GameState) => {
      const { need } = organicsBalance(s);
      return run(s, { type: 'endSol' }).resources.organics - s.resources.organics + need;
    };
    expect(grown(state)).toBe(0);
    expect(grown(repaired(state, AGRARDOME))).toBeGreaterThan(0);
    const flow = async (s: GameState) => ((await get(s, '/shell')) as { resource_flow: object }).resource_flow;
    const without = structuredClone(state);
    without.knowledge = [];
    expect(await flow(state)).toEqual(await flow(without));
  });

  it('a broken lab hides the exact numbers on every screen', async () => {
    const state = broken(SCIENCELAB);
    expect(await get(state, '/command-center')).toMatchObject({ trustNumbersVisible: false });
    expect(await get(repaired(state, SCIENCELAB), '/command-center')).toMatchObject({ trustNumbersVisible: true });
  });

  it('the uplink station pays no relay bonus and takes no orders, but paid goods arrive', async () => {
    const state = broken(UPLINK_STATION);
    const works = repaired(state, UPLINK_STATION);
    const income = (s: GameState) => run(s, { type: 'endSol' }).resources.credits - s.resources.credits;
    expect(income(works) - income(state)).toBe(config.game.credits.relay_bonus_per_uplink_level);

    const orders: Action[] = [
      { type: 'importCompounds', amount: 1 },
      { type: 'importDelayed', resourceId: 5, amount: 1 },
    ];
    for (const order of orders) {
      expect(refusal(state, order)).toBe('building_broken');
      expect(refusal(works, order)).toBe('accepted');
    }
    for (const [taskKey, type] of [
      ['task_nexus_delivery', 'deliver'],
      ['task_nexus_repayment', 'repay'],
    ] as const) {
      const open = (s: GameState) => {
        const copy = structuredClone(s);
        copy.run.objectives = [{ taskKey, target: 3, completedAt: null }] as never;
        return copy;
      };
      expect(refusal(open(state), { type })).toBe('building_broken');
      expect(refusal(open(works), { type })).not.toBe('building_broken');
    }

    let waiting = run(works, { type: 'importDelayed', resourceId: 5, amount: 40 });
    building(waiting, UPLINK_STATION).statusPoints = 0;
    while (waiting.nexusImports.length > 0) waiting = run(waiting, { type: 'endSol' });
    expect(count(waiting, 'colony.nexus_import_delivered')).toBe(1);

    expect(await get(state, '/command-center')).toMatchObject({ uplinkLevel: 0, uplinkBroken: true });
    expect(await get(works, '/command-center')).toMatchObject({ uplinkLevel: 1, uplinkBroken: false });
  });

  it('the security hub softens nothing', () => {
    const state = broken(SECURITY_HUB);
    state.tick = 5;
    state.trustEvents = [{ tick: 5, type: 'encounter_lost' }];
    expect(eventTrust(state)).toBeLessThan(eventTrust(repaired(state, SECURITY_HUB)));
  });

  it('the infirmary does not lower the risk of a plague', () => {
    const plagues = (statusPoints: number) => {
      let hits = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const state = newRun(BigInt(seed));
        build(state, INFIRMARY, 1);
        building(state, INFIRMARY).statusPoints = statusPoints;
        state.tick = 40;
        state.resources.organics = 0;
        state.hunger = { streak: 5, unfed: 1, need: 10 };
        hits += count(run(state, { type: 'endSol' }), 'encounter.plague_triggered');
      }
      return hits;
    };
    expect(plagues(0)).toBeGreaterThan(plagues(20));
  });

  it('the trading post gives no discount', () => {
    const state = broken(TRADING_POST);
    expect(tradeAdvantage(state, 'bar')).toBe(0);
    expect(tradeAdvantage(repaired(state, TRADING_POST), 'bar')).toBeGreaterThan(0);
  });

  it('cannot be secured against a storm, because there is nothing left to save', async () => {
    const state = broken(UPLINK_STATION);
    state.events.push({ tick: state.tick, event: 'encounter.storm_warning', area: 'encounter' });
    const secure: Action = { type: 'secure', buildingId: UPLINK_STATION, instanceId: 1 };
    expect(refusal(state, secure)).toBe('building_broken');
    expect(refusal(repaired(state, UPLINK_STATION), secure)).toBe('accepted');
    const listed = async (s: GameState) =>
      (
        (await get(s, '/command-center')) as { stormFront: { buildings: { building_id: number }[] } }
      ).stormFront.buildings.some((b) => b.building_id === UPLINK_STATION);
    expect(await listed(state)).toBe(false);
    expect(await listed(repaired(state, UPLINK_STATION))).toBe(true);
  });
});
