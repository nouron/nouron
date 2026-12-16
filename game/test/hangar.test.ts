import { config } from '../src/data.ts';
import { describe, expect, it } from 'vitest';
import { act, type Action } from '../src/rules/actions.ts';
import { apAvailable } from '../src/rules/ap.ts';
import { HANGAR } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { economyTick } from '../src/rules/tick.ts';
import { type GameState, parseSave } from '../src/state.ts';

/** A colony with a hangar of the given level, money and provisions. */
function colony(level: number): GameState {
  const state = newRun(7n);
  state.buildings.push({
    buildingId: HANGAR,
    instanceId: 1,
    level,
    statusPoints: 20,
    apSpent: 0,
    tileX: 1,
    tileY: 1,
    pendingUntilTick: null,
    placedAtTick: 0,
    outageUntilTick: null,
    apCapTick: null,
    apCapSpent: 0,
  });
  state.resources.credits = 5000;
  state.resources.organics = 100;
  return state;
}

function ok(state: GameState, action: Action): GameState {
  const result = act(state, action);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

const error = (state: GameState, action: Action): string | null => {
  const result = act(state, action);
  return result.ok ? null : result.error;
};

const request = (shipId: number): Action => ({ type: 'requestShip', shipId, nexusCredit: false, consulAp: 0 });
const fly = (bay: number, missionKey = 'mission_courier_run'): Action => ({
  type: 'dispatch',
  bay,
  missionKey,
  difficulty: 'normal',
});

function ticks(state: GameState, count: number): GameState {
  const next = structuredClone(state);
  for (let i = 0; i < count; i++) economyTick(next);
  return next;
}

describe('hangar', () => {
  it('delivers an ordered ship after its delivery time', () => {
    const ordered = ok(colony(2), request(47));
    expect(ordered.resources.credits).toBe(4500);
    expect(ordered.ships).toMatchObject([
      { id: 1, shipId: 47, bay: 1, state: 'building', deliverAtTick: ordered.tick + 2 },
    ]);
    expect(ticks(ordered, 1).ships[0]?.state).toBe('building');
    expect(ticks(ordered, 2).ships[0]?.state).toBe('docked');
    expect(parseSave(JSON.parse(JSON.stringify(ordered)))).toEqual(ordered);
  });

  it('refuses a ship class above the hangar level', () => {
    expect(error(colony(1), request(37))).toBe('hangar_level_too_low');
  });

  it('lets a ship without a free bay wait and then drops it', () => {
    const full = ok(ok(colony(1), request(85)), request(85));
    expect(full.ships[1]).toMatchObject({ bay: null, state: 'pending', pendingUntilTick: full.tick + 5 });
    expect(ticks(full, 5).ships).toHaveLength(2);
    expect(ticks(full, 6).ships).toHaveLength(1);
  });

  it('flies a mission, wears the ship and pays the reward', () => {
    const docked = ticks(ok(colony(1), request(85)), 1);
    const flying = ok(docked, fly(1));
    expect(flying.resources.organics).toBe(docked.resources.organics - 3);
    expect(apAvailable(flying)).toBe(apAvailable(docked) - 1);
    expect(flying.ships[0]?.state).toBe('dispatched');

    const home = ticks(flying, 2);
    expect(home.ships[0]).toMatchObject({ state: 'docked', statusPoints: 17 });
    expect(home.missions[0]?.state).toBe('completed');
    expect(home.events.some((e) => e.event.startsWith('hangar.mission_'))).toBe(true);
  });

  it('recalls a ship without refund and repairs it', () => {
    const flying = ticks(ok(ticks(ok(colony(1), request(85)), 1), fly(1)), 1);
    const back = ok(flying, { type: 'recall', bay: 1 });
    expect(back.ships[0]).toMatchObject({ state: 'docked', statusPoints: 18.5 });
    expect(back.missions[0]?.state).toBe('recalled');
    expect(ok(back, { type: 'repairShip', bay: 1 }).ships[0]?.statusPoints).toBe(20);
    expect(error(back, { type: 'recall', bay: 1 })).toBe('no_active_mission');
  });

  it('refuses a ship that could not come home', () => {
    const docked = ticks(ok(colony(1), request(85)), 1);
    const ship = docked.ships[0];
    if (ship) ship.statusPoints = 3;
    expect(error(docked, fly(1))).toBe('ship_too_worn');
  });

  it('says so when a mission is not ported', () => {
    const docked = ticks(ok(colony(3), request(85)), 1);
    // The expedition needs a freighter; how it got into the bay does not matter here.
    for (const ship of docked.ships) ship.shipId = config.ships.freighter.id;
    expect(error(docked, fly(1, 'mission_ruin_expedition'))).toBe('mission_not_ported');
  });

  it('takes at most 20 AP of negotiation, like the PHP request validation', () => {
    const order: Action = { type: 'requestShip', shipId: 85, nexusCredit: false, consulAp: 21 };
    expect(error(colony(1), order)).toBe('invalid_consul_ap');
  });

  it('brings home several ships bay by bay, whatever was launched first', () => {
    const state = ticks(ok(colony(1), request(85)), 1);
    state.ships.push({ ...structuredClone(state.ships[0] as GameState['ships'][number]), id: 99, bay: 0 });
    const flying = ok(ok(state, fly(1)), fly(0));
    // The apron drone breaks down on the Sol the other one comes home.
    const apron = flying.ships.find((s) => s.bay === 0);
    if (apron) apron.statusPoints = 3;
    const results = ticks(flying, 2).events.filter((e) => e.event.startsWith('hangar.mission_'));
    expect(results[0]?.event).toBe('hangar.mission_aborted');
    expect(results).toHaveLength(2);
  });
});
