import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { advisorId } from '../src/rules/ap.ts';
import {
  assignShip,
  dispatch,
  ensureGiftDrone,
  grantFreeShip,
  hangarDeliveries,
  hangarMissions,
  missionAp,
  provisions,
  recall,
  repairShip,
  requestShip,
  successChance,
} from '../src/rules/hangar.ts';
import { COMMAND_CENTER, HANGAR } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const DRONE = 85;
const FREIGHTER = 47;
const CORVETTE = 37;
const CARTOGRAPHY = config.knowledge.cartography.id;

const refusal = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};
const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('missing value');
  return value;
};

/** A level-3 hangar, money and food; Sol 10. */
function colony(hangar = 3) {
  const state = newRun(7n);
  state.tick = 10;
  build(state, HANGAR, hangar);
  Object.assign(state.resources, { credits: 5000, organics: 100 });
  return state;
}
const docked = (state: GameState, shipId: number, bay: number, statusPoints = 20) => {
  state.ships.push({
    id: state.nextShipId++,
    shipId,
    bay,
    state: 'docked',
    statusPoints,
    apSpent: 0,
    deliverAtTick: null,
    pendingUntilTick: null,
  });
  return must(state.ships.at(-1));
};
const request =
  (state: GameState, shipId: number, consulAp = 0, nexusCredit = false) =>
  () => {
    requestShip(state, { shipId, consulAp, nexusCredit });
  };
const send =
  (state: GameState, missionKey: string, difficulty: 'easy' | 'normal' | 'hard' = 'normal', bay = 1) =>
  () => {
    dispatch(state, { bay, missionKey, difficulty });
  };
const know = (state: GameState, researchId: number, level: number) => {
  state.knowledge.push({ researchId, level, apSpent: 0, statusPoints: 20 });
};

describe('getting ships', () => {
  it('the gift drone lands once, only with a hangar', () => {
    const bare = newRun(7n);
    ensureGiftDrone(bare);
    expect(bare.ships).toEqual([]);
    const state = colony(1);
    ensureGiftDrone(state);
    ensureGiftDrone(state);
    expect(state.ships).toEqual([expect.objectContaining({ shipId: DRONE, bay: 0, state: 'docked' })]);
  });

  it('an order costs Credits and builds towards the first free bay', () => {
    const state = colony();
    requestShip(state, { shipId: DRONE, nexusCredit: false, consulAp: 0 });
    expect(state.resources.credits).toBe(4700);
    expect(state.ships.at(-1)).toMatchObject({ bay: 1, state: 'building', deliverAtTick: 11 });
    grantFreeShip(state, FREIGHTER);
    expect(state.resources.credits).toBe(4700);
    expect(state.ships.at(-1)).toMatchObject({ bay: 2, state: 'building', deliverAtTick: 12 });
  });

  it('with all bays taken the ship waits five Sols and then goes', () => {
    const state = colony(1);
    docked(state, DRONE, 1);
    grantFreeShip(state, DRONE);
    expect(state.ships.at(-1)).toMatchObject({ bay: null, state: 'pending', pendingUntilTick: 15 });
    state.tick = 15;
    hangarDeliveries(state);
    expect(state.ships).toHaveLength(2);
    state.tick = 16;
    hangarDeliveries(state);
    expect(state.ships).toHaveLength(1);
  });

  it('a built ship docks on its delivery Sol', () => {
    const state = colony();
    requestShip(state, { shipId: FREIGHTER, nexusCredit: false, consulAp: 0 });
    state.tick = 11;
    hangarDeliveries(state);
    expect(state.ships[0]?.state).toBe('building');
    state.tick = 12;
    hangarDeliveries(state);
    expect(state.ships[0]).toMatchObject({ state: 'docked', deliverAtTick: null });
  });

  it('a consul lowers the price per AP, Nexus credit adds debt and delivers at once', () => {
    const state = colony();
    hire(state, advisorId('trader'), 2);
    requestShip(state, { shipId: FREIGHTER, nexusCredit: false, consulAp: 1 });
    expect(state.resources.credits).toBe(5000 - (500 - 180));
    expect(state.apUsed).toEqual({ tick: 10, amount: 1 });
    build(state, COMMAND_CENTER, 2);
    const debt = state.run.nexusDebt;
    requestShip(state, { shipId: DRONE, nexusCredit: true, consulAp: 0 });
    expect(state.run.nexusDebt).toBe(debt + 300);
    expect(state.ships.at(-1)?.deliverAtTick).toBe(10);
    expect(state.trustEvents.at(-1)).toEqual({ tick: 11, type: 'nexus_credit' });
  });

  it('refuses what is missing', () => {
    const state = colony(1);
    expect(refusal(request(state, 1))).toBe('ship_not_orderable');
    expect(refusal(request(state, CORVETTE))).toBe('hangar_level_too_low');
    expect(refusal(request(state, DRONE, 21))).toBe('invalid_consul_ap');
    expect(refusal(request(state, DRONE, 1))).toBe('consul_required');
    expect(refusal(request(state, DRONE, 0, true))).toBe('nexus_credit_cc_level');
    state.resources.credits = 0;
    expect(refusal(request(state, DRONE))).toBe('insufficient_credits');
    hire(state, advisorId('trader'), 1);
    state.apUsed = { tick: 10, amount: 999 };
    expect(refusal(request(state, DRONE, 1))).toBe('insufficient_ap');
  });
});

describe('bays and repair', () => {
  it('a waiting ship is assigned to an open, free bay', () => {
    const state = colony(2);
    docked(state, DRONE, 1);
    const ship = docked(state, DRONE, 1);
    Object.assign(ship, { bay: null, state: 'pending', pendingUntilTick: 15 });
    const assign = (bay: number) => () => {
      assignShip(state, ship.id, bay);
    };
    expect(refusal(assign(0))).toBe('bay_reserved');
    expect(refusal(assign(1))).toBe('hangar_occupied');
    expect(refusal(assign(3))).toBe('bay_closed');
    assignShip(state, ship.id, 2);
    expect(ship).toMatchObject({ bay: 2, state: 'docked', pendingUntilTick: null });
    expect(refusal(assign(2))).toBe('ship_not_pending');
  });

  it('a click repairs six status points for one AP, up to full', () => {
    const state = colony();
    const ship = docked(state, DRONE, 1, 10);
    repairShip(state, 1);
    expect(ship).toMatchObject({ statusPoints: 16, apSpent: 1 });
    repairShip(state, 1);
    expect(ship.statusPoints).toBe(20);
    expect(
      refusal(() => {
        repairShip(state, 1);
      }),
    ).toBe('ship_full_status');
    expect(
      refusal(() => {
        repairShip(state, 2);
      }),
    ).toBe('no_docked_ship');
    state.apUsed = { tick: 10, amount: 999 };
    expect(
      refusal(() => {
        repairShip(state, 1);
      }),
    ).toBe('ap_limit');
  });
});

describe('dispatch and recall', () => {
  it('takes AP and provisions, a recall brings the ship home', () => {
    const state = colony();
    const ship = docked(state, DRONE, 1);
    dispatch(state, { bay: 1, missionKey: 'mission_courier_run', difficulty: 'easy' });
    expect(ship.state).toBe('dispatched');
    expect(state.resources.organics).toBe(97);
    expect(state.apUsed).toEqual({ tick: 10, amount: 1 });
    recall(state, 1);
    expect(ship.state).toBe('docked');
    expect(state.missions[0]).toMatchObject({ state: 'recalled', recallTick: 10 });
    expect(
      refusal(() => {
        recall(state, 1);
      }),
    ).toBe('no_active_mission');
  });

  it('refuses the wrong ship, mission, knowledge, wear and stores', () => {
    const state = colony();
    expect(refusal(send(state, 'no_such_mission'))).toBe('unknown_mission');
    expect(refusal(send(state, 'mission_courier_run', 'hard'))).toBe('invalid_difficulty');
    expect(refusal(send(state, 'mission_courier_run'))).toBe('no_ship_in_hangar');
    const ship = docked(state, DRONE, 1);
    expect(refusal(send(state, 'mission_supply_run'))).toBe('wrong_ship_type');
    expect(refusal(send(state, 'mission_data_sweep'))).toBe('knowledge_gate');
    know(state, CARTOGRAPHY, 1);
    expect(refusal(send(state, 'mission_data_sweep'))).toBe('invalid_target');
    ship.statusPoints = 3;
    expect(refusal(send(state, 'mission_courier_run'))).toBe('ship_too_worn');
    ship.statusPoints = 20;
    state.resources.organics = 0;
    expect(refusal(send(state, 'mission_courier_run'))).toBe('no_organika');
    state.apUsed = { tick: 10, amount: 999 };
    expect(refusal(send(state, 'mission_courier_run'))).toBe('no_nav_ap');
    ship.state = 'building';
    expect(refusal(send(state, 'mission_courier_run'))).toBe('ship_not_docked');
    docked(state, CORVETTE, 2);
    build(state, HANGAR, 1);
    state.buildings = state.buildings.filter((b) => b.buildingId !== HANGAR);
    build(state, HANGAR, 1);
    expect(refusal(send(state, 'mission_escort_convoy', 'normal', 2))).toBe('ship_inactive');
  });

  it('long flights cost more AP, cartography saves one from level 2 and lowers the food per Sol', () => {
    const state = colony();
    expect([1, 3, 5].map((d) => missionAp(state, d))).toEqual([1, 2, 3]);
    const sweep = { requires: { knowledge: { cartography: 1 } } };
    know(state, CARTOGRAPHY, 1);
    expect(provisions(state, sweep, 3)).toBe(9);
    must(state.knowledge[0]).level = 2;
    expect([1, 3, 5].map((d) => missionAp(state, d))).toEqual([1, 1, 2]);
    expect(provisions(state, sweep, 3)).toBe(6);
    must(state.knowledge[0]).level = 5;
    expect(provisions(state, sweep, 3)).toBe(3);
    expect(provisions(state, { requires: [], extra_cost: { organics: 10 } }, 2)).toBe(16);
  });

  it('pilot rank and surplus knowledge raise the success chance up to the cap', () => {
    const state = colony();
    expect(successChance(state, { requires: [] }, 'normal')).toBeCloseTo(0.7);
    hire(state, advisorId('pilot'), 2);
    know(state, CARTOGRAPHY, 3);
    const gated = { requires: { knowledge: { cartography: 1 } } };
    expect(successChance(state, gated, 'normal')).toBeCloseTo(0.7 + 0.1 + 0.06);
    expect(successChance(state, gated, 'easy')).toBe(0.95);
  });
});

describe('the flight home', () => {
  /** Sends a ship and runs the hangar tick until the given Sol. */
  const flown = (state: GameState, missionKey: string, difficulty: 'easy' | 'normal' | 'hard', sols: number) => {
    dispatch(state, { bay: 1, missionKey, difficulty, researchId: CARTOGRAPHY });
    for (let i = 0; i < sols; i++) {
      state.tick += 1;
      hangarMissions(state);
    }
  };

  it('wears the ship every Sol and pays after twice the distance', () => {
    const state = colony();
    const ship = docked(state, DRONE, 1);
    flown(state, 'mission_courier_run', 'normal', 1);
    expect(state.missions[0]?.state).toBe('active');
    expect(ship.statusPoints).toBe(18.5);
    state.tick += 1;
    hangarMissions(state);
    expect(state.missions[0]?.state).toBe('completed');
    expect(ship).toMatchObject({ statusPoints: 17, state: 'docked' });
    const won = state.missions[0]?.succeeded === true;
    expect(state.resources.credits).toBe(5000 + (won ? 180 : 0));
    expect(state.events.at(-1)?.event).toBe(won ? 'hangar.mission_completed' : 'hangar.mission_failed');
  });

  it('a ship worn down on the way aborts', () => {
    const state = colony();
    const ship = docked(state, DRONE, 1);
    flown(state, 'mission_courier_run', 'normal', 0);
    ship.statusPoints = 1;
    hangarMissions(state);
    expect(ship).toMatchObject({ statusPoints: 0, state: 'docked' });
    expect(state.missions[0]?.state).toBe('aborted');
  });

  /** Runs seeds until the mission came out as wanted; the roll itself is seeded. */
  const outcome = (missionKey: string, difficulty: 'normal' | 'hard', success: boolean, shipId = DRONE) => {
    for (let seed = 1n; seed < 60n; seed++) {
      const state = colony();
      state.seed = seed.toString();
      know(state, CARTOGRAPHY, 3);
      build(state, COMMAND_CENTER, 5); // lets the data sweep's AP in
      const ship = docked(state, shipId, 1);
      const before = structuredClone(state.resources);
      flown(state, missionKey, difficulty, 10);
      if (state.missions[0]?.succeeded === success) return { state, ship, before };
    }
    throw new Error('no seed gave this outcome');
  };

  it('a failed hard flight costs one extra status point', () => {
    const { ship, state, before } = outcome('mission_long_range_expedition', 'hard', false);
    expect(ship.statusPoints).toBe(20 - 10 * 1.5 - 1);
    expect(state.resources.credits).toBe(before.credits);
  });

  it('a long expedition brings one of its loot kinds, scaled by the difficulty', () => {
    const { state } = outcome('mission_long_range_expedition', 'hard', true);
    const rewards = state.events.find((e) => e.event === 'hangar.mission_completed')?.params.rewards ?? {};
    const [[kind, value]] = Object.entries(rewards) as [[string, number]];
    const range = { credits: [980, 1540], compounds: [11, 17], regolith: [42, 63] }[kind] as [number, number];
    expect(value).toBeGreaterThanOrEqual(range[0]);
    expect(value).toBeLessThanOrEqual(range[1]);
  });

  it('a recon flight opens two tiles, a data sweep feeds its knowledge, a convoy adds trust', () => {
    const recon = outcome('mission_recon_flight', 'normal', true);
    const open = (s: GameState) => s.tiles.filter((t) => t.isExplored).length;
    expect(open(recon.state)).toBe(open(newRun(7n)) + 2);
    const paid = (s: GameState) => s.events.find((e) => e.event === 'hangar.mission_completed')?.params.rewards;
    expect(paid(recon.state)).toEqual({ reveal_tiles: 2 });
    const aid = outcome('mission_aid_transport', 'normal', true, FREIGHTER);
    expect(paid(aid.state)).toMatchObject({ trust: config.game.trust.events.encounter_won });
    const sweep = outcome('mission_data_sweep', 'normal', true);
    expect(sweep.state.events.some((e) => e.event.startsWith('knowledge.bonus'))).toBe(true);
    const convoy = outcome('mission_aid_transport', 'normal', true, FREIGHTER);
    expect(convoy.state.trustEvents.at(-1)?.type).toBe('encounter_won');
    expect(convoy.state.resources.credits).toBe(5180);
  });
});
