// T71: Nexus asks for something that hits the colonists. Both answers have a price and something to gain.
import { describe, expect, it } from 'vitest';
import { requestAnswer, shipToRequest } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { scenario } from '../bot/scenario.ts';
import { BotSession } from '../bot/session.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import type { GameEvent } from '../src/events.ts';
import { act } from '../src/rules/actions.ts';
import { requestShip } from '../src/rules/hangar.ts';
import { openHomeChannel, relayIncome } from '../src/rules/homeChannel.ts';
import { COMMAND_CENTER, HANGAR, UPLINK_STATION } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { openRequest } from '../src/rules/nexusEffects.ts';
import { answerRequest, nexusRequests } from '../src/rules/nexusRequests.ts';
import { solReport } from '../src/rules/solReport.ts';
import { nextTrust, trustBreakdown } from '../src/rules/tick.ts';
import { importDelay, unitPrice } from '../src/rules/trade.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const rules = config.game.nexus_requests;
const [first = 0] = rules.ticks;
const DRONE = 85;
const FREIGHTER = 47;

function colony(tick = first) {
  const state = newRun(7n);
  state.tick = tick;
  state.run.phase = 2;
  state.run.phase2StartTick = 8;
  build(state, COMMAND_CENTER, 2);
  build(state, UPLINK_STATION, 1);
  build(state, HANGAR, 3);
  Object.assign(state.resources, { credits: 9000, organics: 100, compounds: 0 });
  return state;
}
/** A request of this kind was just answered. */
function answered(kind: (typeof rules.kinds)[number], accept: boolean) {
  const state = colony();
  state.events.push({ tick: state.tick, event: 'run.nexus_request', area: 'run', params: { kind } });
  answerRequest(state, accept);
  return state;
}
const at = (state: GameState, sols: number): GameState => ({ ...state, tick: state.tick + sols });

describe('asking', () => {
  it('asks on the planned Sols, each kind before one comes back', () => {
    const kinds = rules.ticks.map((tick) => {
      const state = colony(tick);
      nexusRequests(state);
      return openRequest(state)?.kind;
    });
    expect(new Set(kinds.slice(0, 3))).toEqual(new Set(rules.kinds));
    const quiet = colony(first + 1);
    nexusRequests(quiet);
    expect(openRequest(quiet)).toBeNull();
  });

  it('stays quiet in phase 1', () => {
    const state = colony();
    state.run.phase = 1;
    nexusRequests(state);
    expect(openRequest(state)).toBeNull();
  });

  it('does not ask for the line while the colonists have it', () => {
    for (const tick of rules.ticks) {
      const state = colony(tick - 1);
      openHomeChannel(state);
      state.tick = tick;
      nexusRequests(state);
      expect(openRequest(state)?.kind).not.toBe('relay');
    }
  });

  it('does not ask for a line that does not work', () => {
    for (const tick of rules.ticks) {
      const state = colony(tick);
      state.buildings = state.buildings.filter((b) => b.buildingId !== UPLINK_STATION);
      nexusRequests(state);
      expect(openRequest(state)?.kind).not.toBe('relay');
    }
  });

  it('never asks for the same thing twice in a row, whatever it has to skip', () => {
    for (const seed of ['0', '1', '2']) {
      const state = colony();
      state.seed = seed;
      state.buildings = state.buildings.filter((b) => b.buildingId !== UPLINK_STATION);
      const kinds = rules.ticks.map((tick) => {
        state.tick = tick;
        nexusRequests(state);
        const kind = openRequest(state)?.kind;
        answerRequest(state, true);
        return kind;
      });
      kinds.slice(1).forEach((kind, i) => {
        expect(kind).not.toBe(kinds[i]);
      });
    }
  });

  it('counts silence as a refusal without the thanks of the colonists', () => {
    const state = colony();
    nexusRequests(state);
    state.tick += rules.answer_sols - 1;
    nexusRequests(state);
    expect(openRequest(state)?.solsLeft).toBe(1);
    state.tick++;
    nexusRequests(state);
    expect(openRequest(state)).toBeNull();
    expect(state.events.at(-1)?.event).toBe('run.nexus_request_lapsed');
    expect(trustBreakdown(at(state, 1)).nexus).toBe(0);
  });
});

describe('answering', () => {
  it('moves Trust from the next Sol until the run ends', () => {
    const yes = answered('supply', true);
    expect(trustBreakdown(yes).nexus).toBe(0);
    expect(trustBreakdown(at(yes, 1)).nexus).toBe(rules.trust_accepted);
    expect(trustBreakdown(at(yes, 40)).nexus).toBe(rules.trust_accepted);
    const no = answered('supply', false);
    expect(trustBreakdown(at(no, 40)).nexus).toBe(rules.trust_refused);
    expect(nextTrust(no) - nextTrust(yes)).toBe(rules.trust_refused - rules.trust_accepted);
  });

  it('works once, and only on an open request', () => {
    const state = colony();
    expect(act(state, { type: 'answerRequest', accept: true })).toMatchObject({ ok: false, error: 'no_request' });
    nexusRequests(state);
    const done = act(state, { type: 'answerRequest', accept: true });
    if (!done.ok) throw new Error(done.error);
    expect(act(done.state, { type: 'answerRequest', accept: false })).toMatchObject({ ok: false, error: 'no_request' });
  });
});

describe('the line', () => {
  const normal = config.game.credits.relay_bonus_per_uplink_level;

  it('pays double after a yes and nothing after a no, for the promised Sols', () => {
    const yes = answered('relay', true);
    const no = answered('relay', false);
    for (const sols of [1, rules.effect_sols]) {
      expect(relayIncome(at(yes, sols))).toBe(rules.relay_factor * normal);
      expect(relayIncome(at(no, sols))).toBe(0);
    }
    expect(relayIncome(at(yes, rules.effect_sols + 1))).toBe(normal);
    expect(relayIncome(at(no, rules.effect_sols + 1))).toBe(normal);
  });

  it('cannot go to the colonists while Nexus blocks it', () => {
    const no = answered('relay', false);
    expect(act(no, { type: 'openHomeChannel' })).toMatchObject({ ok: false, error: 'home_channel_cut' });
    expect(act(at(no, rules.effect_sols), { type: 'openHomeChannel' }).ok).toBe(true);
  });
});

describe('the line while Nexus asks for it', () => {
  it('stays with Nexus until the answer, so that no answer is wasted', () => {
    const state = colony();
    state.events.push({ tick: state.tick, event: 'run.nexus_request', area: 'run', params: { kind: 'relay' } });
    expect(act(state, { type: 'openHomeChannel' })).toMatchObject({ ok: false, error: 'home_channel_asked' });
    answerRequest(state, true);
    expect(act(state, { type: 'openHomeChannel' }).ok).toBe(true);
  });
});

describe('deliveries', () => {
  const order = (state: GameState, nexusCredit = false) =>
    act(state, { type: 'requestShip', shipId: FREIGHTER, nexusCredit, consulAp: 0 });

  it('arrive on the next Sol after a yes', () => {
    const yes = answered('delivery', true);
    expect(importDelay(yes)).toBe(1);
    requestShip(yes, { shipId: FREIGHTER, nexusCredit: false, consulAp: 0 });
    expect(yes.ships.at(-1)?.deliverAtTick).toBe(yes.tick + 1);
  });

  it('take longer after a no, and no ship comes on credit', () => {
    const no = answered('delivery', false);
    expect(importDelay(no)).toBe(importDelay(colony()) + rules.extra_delivery_sols);
    expect(order(no, true)).toMatchObject({ ok: false, error: 'nexus_credit_blocked' });
    const later = at(no, rules.effect_sols);
    expect(importDelay(later)).toBe(importDelay(colony()));
    expect(order(later, true).ok).toBe(true);
    requestShip(no, { shipId: DRONE, nexusCredit: false, consulAp: 0 });
    expect(no.ships.at(-1)?.deliverAtTick).toBe(no.tick + 1 + rules.extra_delivery_sols);
  });
});

describe('supplies', () => {
  it('land in the colony at once after a yes', () => {
    const yes = answered('supply', true);
    expect(yes.resources.compounds).toBe(rules.drop.compounds);
    expect(yes.resources.organics).toBe(100 + rules.drop.organics);
  });

  it('cost more after a no, ships too', () => {
    const no = answered('supply', false);
    const raised = (price: number) => Math.round((price * (100 + rules.surcharge_percent)) / 100);
    for (const id of [3, 4, 5]) expect(unitPrice(no, id)).toBe(raised(unitPrice(colony(), id)));
    const credits = no.resources.credits;
    requestShip(no, { shipId: DRONE, nexusCredit: false, consulAp: 0 });
    expect(credits - no.resources.credits).toBe(raised(config.ships.drone.nexus_cost));
    expect(unitPrice(at(no, rules.effect_sols), 4)).toBe(unitPrice(colony(), 4));
  });
});

describe('what the player sees', () => {
  async function load(change: (state: GameState) => void) {
    const session = parseSession(await scenario('phase2'));
    if (!session.run) throw new Error('no run');
    build(session.run.state, UPLINK_STATION, 1);
    change(session.run.state);
    const store = memorySessionStore(JSON.stringify(session));
    const api = createLocalApi({ store, texts: de, newSeed: () => 1, today: () => 't' }, routes);
    return async (method: string, path: string, body?: object) =>
      (await api.handle(method, path, body)).body as Record<string, unknown>;
  }
  const ask =
    (kind: string, ago = 0) =>
    (state: GameState) =>
      void state.events.push({
        tick: state.tick - ago,
        event: 'run.nexus_request',
        area: 'run',
        params: { kind },
      } as GameEvent);

  it('shows the request, takes the answer and then names what it does', async () => {
    const call = await load(ask('delivery'));
    expect((await call('GET', '/command-center')).nexusRequest).toMatchObject({
      kind: 'delivery',
      sols_left: rules.answer_sols,
      trust_accepted: rules.trust_accepted,
    });
    expect(await call('POST', '/nexus/request', { accept: false })).toMatchObject({ ok: true });
    const after = await call('GET', '/command-center');
    expect(after.nexusRequest).toBeNull();
    expect(after.nexusFavours).toEqual([{ kind: 'delivery', good: false, sols_left: rules.effect_sols }]);
    expect(await call('GET', '/hangar')).toMatchObject({
      canUseNexusCredit: false,
      creditBlockedSols: rules.effect_sols,
    });
    expect(await call('POST', '/nexus/request', { accept: true })).toMatchObject({
      ok: false,
      message: de.colony.no_request,
    });
  });

  it('warns when a yes would end the run', async () => {
    const risk = async (ships: number) => {
      const call = await load((state) => {
        ask('supply')(state);
        for (let i = 0; i < ships; i++) state.trustEvents.push({ tick: 0, type: 'nexus_credit' });
      });
      const { nexusRequest } = (await call('GET', '/command-center')) as { nexusRequest: { trust_risk: boolean } };
      const { creditTrustRisk } = await call('GET', '/hangar');
      return [nexusRequest.trust_risk, creditTrustRisk];
    };
    expect(await risk(0)).toEqual([false, false]);
    expect(await risk(30)).toEqual([true, true]);
  });

  it('says on the home channel card that the answer comes first', async () => {
    const call = await load(ask('relay'));
    expect((await call('GET', '/command-center')).homeChannel).toMatchObject({ status: 'asked' });
  });

  it('takes the badge off an answered request and does not count the own answer as unread', async () => {
    const call = await load(ask('supply'));
    const top = async () =>
      (
        (await call('GET', '/comm-log?tab=nexus')).entries as { event: string; badge: string | null; open: boolean }[]
      ).find((e) => e.event === 'run.nexus_request');
    expect(await top()).toMatchObject({ open: true, badge: de.comm_log.nexus_events.run.nexus_request.badge });
    await call('POST', '/nexus/request', { accept: true });
    expect((await call('GET', '/shell')).unread_nexus_count).toBe(0);
    expect(await top()).toMatchObject({ open: false, badge: null });
  });

  it('names a new request and a blocked line in the Sol report', () => {
    const labels = (before: GameState, after: GameState) =>
      solReport(before, after, (key) => key).groups.flatMap((g) => g.lines.map((l) => `${l.label} ${l.detail}`));
    const before = colony(first - 1);
    const after = colony(first);
    nexusRequests(after);
    expect(labels(before, after).join()).toContain('colony.sol_report_request');
    const no = answered('relay', false);
    expect(labels(no, at(no, 1)).join()).toContain('colony.sol_report_relay_cut');
  });

  it('blocks the home channel on the card after a no', async () => {
    const call = await load(ask('relay'));
    await call('POST', '/nexus/request', { accept: false });
    expect((await call('GET', '/command-center')).homeChannel).toMatchObject({ status: 'cut' });
    expect(await call('POST', '/colony/home-channel')).toMatchObject({ message: de.colony.home_channel_busy });
  });

  it('reminds on the last Sol only', async () => {
    const due = async (ago: number) => (await (await load(ask('supply', ago)))('GET', '/shell')).request_due;
    expect(await due(0)).toBe(false);
    expect(await due(rules.answer_sols - 1)).toBe(true);
  });

  it('reads like the request in the Nexus messages', async () => {
    const call = await load(ask('supply'));
    const { entries } = await call('GET', '/comm-log?tab=nexus');
    expect((entries as { body: string }[])[0]?.body).toBe(de.comm_log.nexus_events.run.nexus_request.body_supply);
  });
});

describe('the playtest bot', () => {
  async function answer(profile: string, change: (state: GameState) => void = () => {}) {
    const bot = await BotSession.boot(7, namedProfile(profile, 'cantina', 'utility'));
    const { state } = bot;
    Object.assign(state.run, { phase: 2, phase2StartTick: state.tick });
    state.events.push({ tick: state.tick, event: 'run.nexus_request', area: 'run', params: { kind: 'supply' } });
    change(state);
    return requestAnswer(bot);
  }

  it('agrees while no band is at stake', async () => {
    expect(await answer('default')).toEqual({ accept: true });
  });

  it('refuses when a yes would cost a band', async () => {
    const lower = (state: GameState) => {
      const content = config.game.trust.bands.find((b) => b.key === 'stable')?.min ?? 0;
      const surplus = nextTrust(state) - content;
      for (let i = 0; i < Math.ceil(surplus / 3); i++) state.trustEvents.push({ tick: 0, type: 'nexus_credit' });
    };
    expect(await answer('default', lower)).toEqual({ accept: false });
  });

  it('counts the surcharge when it looks at a ship', async () => {
    const bot = await BotSession.boot(7, namedProfile('default', 'cantina', 'utility'));
    const { state } = bot;
    build(state, HANGAR, 1);
    state.ships = [];
    state.resources.credits = config.ships.drone.nexus_cost;
    expect(shipToRequest(bot)).toBe(DRONE);
    state.events.push({
      tick: state.tick,
      event: 'run.nexus_request_refused',
      area: 'run',
      params: { kind: 'supply' },
    });
    expect(shipToRequest(bot)).toBeNull();
  });

  it('agrees to everything without a plan', async () => {
    expect(await answer('aimless')).toEqual({ accept: true });
  });
});
