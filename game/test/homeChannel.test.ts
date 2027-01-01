// The colonists get the line of the Uplink Station for some Sols (owner 2027-01-01).
import { describe, expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { creditsNet } from '../src/api/commandCenter.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import en from '../src/data/lang/en.json' with { type: 'json' };
import { act } from '../src/rules/actions.ts';
import { channelTrust, relayIncome } from '../src/rules/homeChannel.ts';
import { SCIENCELAB, UPLINK_STATION } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { solReport } from '../src/rules/solReport.ts';
import { economyTick, homesickTrust, nextTrust, trustBreakdown } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

const { trust_per_uplink_level: per, sols, fade_sols: fade, pause_sols: pause } = config.game.trust.home_channel;
const relay = config.game.credits.relay_bonus_per_uplink_level;
const t = (key: string) => key;

function colony(level = 1): GameState {
  const state = newRun(3n);
  state.tick = 20;
  state.resources.organics = 5000;
  if (level > 0) build(state, UPLINK_STATION, level);
  return state;
}
const open = (state: GameState) => act(state, { type: 'openHomeChannel' });
function opened(level = 1): GameState {
  const result = open(colony(level));
  if (!result.ok) throw new Error(result.error);
  return result.state;
}
const at = (state: GameState, after: number): GameState => ({ ...state, tick: 20 + after });
const station = (state: GameState) => {
  const found = state.buildings.find((b) => b.buildingId === UPLINK_STATION);
  if (!found) throw new Error('no uplink');
  return found;
};

describe('the home channel', () => {
  it.each([1, 2, 3])('gives trust and takes the relay payment for the same Sols on level %d', (level) => {
    const state = opened(level);
    const full = per * level;
    const run = Array.from({ length: sols + 2 }, (_, i) => at(state, i));
    expect(run.map(relayIncome)).toEqual([relay * level, ...Array<number>(sols).fill(0), relay * level]);
    expect(run.slice(0, -1).map(channelTrust)).toEqual([0, ...Array<number>(sols).fill(full)]);
  });

  it('fades out step by step instead of ending at once', () => {
    for (const level of [1, 2, 3]) {
      const state = opened(level);
      const after = Array.from({ length: fade + 1 }, (_, i) => channelTrust(at(state, sols + 1 + i)));
      expect(after.at(-1)).toBe(0);
      expect(after.slice(0, -1).every((value) => value > 0)).toBe(true);
      expect(after).toEqual([...after].sort((a, b) => b - a));
      expect(after[1]).toBeLessThan(per * level);
    }
  });

  it('leaves homesickness as it is', () => {
    const state = at(opened(), 5);
    expect(trustBreakdown(state).homesick).toBe(homesickTrust(state));
    expect(trustBreakdown(state).channel).toBe(per);
  });

  it('can be opened again only after the pause', () => {
    const state = opened();
    for (const after of [0, sols, sols + pause - 1]) {
      expect(open(at(state, after))).toMatchObject({ ok: false, error: 'home_channel_busy' });
    }
    expect(open(at(state, sols + pause)).ok).toBe(true);
  });

  it('needs a station that works', () => {
    expect(open(colony(0))).toMatchObject({ ok: false, error: 'uplink_required' });
    const broken = colony();
    station(broken).statusPoints = 0;
    expect(open(broken)).toMatchObject({ ok: false, error: 'building_broken' });
  });

  it('gives nothing while the station is broken, and the Sols run on', () => {
    const state = at(opened(), 3);
    station(state).statusPoints = 0;
    expect([channelTrust(state), relayIncome(state)]).toEqual([0, 0]);
    station(state).statusPoints = 20;
    expect([channelTrust(state), relayIncome(state)]).toEqual([per, 0]);
  });

  it('is part of every preview on the edges of the time', () => {
    for (const after of [0, sols - 1, sols, sols + fade]) {
      const before = structuredClone(at(opened(), after));
      const expected = { trust: nextTrust(before), credits: before.resources.credits + creditsNet(before) };
      const next = structuredClone(before);
      economyTick(next);
      expect({ trust: next.resources.trust, credits: next.resources.credits }).toEqual(expected);
    }
  });

  it('costs no debt, and Nexus writes only the first time', () => {
    const state = opened();
    expect(state.run.nexusDebt).toBe(colony().run.nexusDebt);
    const again = open(at(state, sols + pause));
    if (!again.ok) throw new Error(again.error);
    const named = (name: string) => again.state.events.filter((e) => e.event === name);
    expect(named('colony.home_channel_opened')).toHaveLength(2);
    expect(named('run.nexus_home_channel')).toHaveLength(1);
  });

  it('shows in the Sol report when it starts to count and when Nexus takes the line back', () => {
    const lines = (after: number) => {
      const before = structuredClone(at(opened(), after));
      build(before, SCIENCELAB, 1);
      before.resources.trust = trustBreakdown(before).total;
      const next = structuredClone(before);
      economyTick(next);
      return JSON.stringify(solReport(before, next, t));
    };
    expect(lines(0)).toContain(`resources.popup_trust_channel +${String(per)}`);
    expect(lines(0)).toContain('colony.sol_report_relay_channel');
    expect(lines(0)).not.toContain('colony.sol_report_channel_end');
    expect(lines(sols)).toContain('colony.sol_report_channel_end');
    expect(lines(sols)).not.toContain('colony.sol_report_relay_channel');
  });

  it('loads a save from before the channel', async () => {
    const session = parseSession(await scenario('phase2'));
    if (!session.run) throw new Error('no run');
    const parts = { base: 50, buildings: 0, research: 0, events: 0, hunger: 0, homesick: 0, total: 50 };
    Object.assign(session.run.state, { trustParts: parts });
    expect(parseSession(JSON.stringify(session)).run?.state.trustParts).toMatchObject({ channel: 0 });
  });

  it('is offered on the command center card with everything it costs and brings', async () => {
    const session = parseSession(await scenario('phase2'));
    if (!session.run) throw new Error('no run');
    build(session.run.state, UPLINK_STATION, 2);
    const store = memorySessionStore(JSON.stringify(session));
    const api = createLocalApi({ store, texts: en, newSeed: () => 1, today: () => 't' }, routes);
    const card = async () => ((await api.handle('GET', '/command-center')).body as { homeChannel: object }).homeChannel;
    expect(await card()).toMatchObject({ status: 'ready', trust: 2 * per, relay: 2 * relay, total: 2 * relay * sols });
    expect((await api.handle('POST', '/colony/home-channel')).body).toMatchObject({ ok: true });
    expect(await card()).toMatchObject({ status: 'open', sols_left: sols });
    const refused = await api.handle('POST', '/colony/home-channel');
    expect(refused.status).toBe(422);
    expect((refused.body as { message: string }).message).not.toContain('home_channel');
  });

  it('warns when the upkeep cannot be paid without the relay fee', async () => {
    const risk = async (credits: number) => {
      const session = parseSession(await scenario('phase2'));
      if (!session.run) throw new Error('no run');
      const { state } = session.run;
      build(state, UPLINK_STATION, 1);
      state.resources.credits = credits;
      state.advisors = [35, 36, 89].map((id) => ({ personellId: id, rank: 3, activeTicks: 0, lockedUntilTick: null }));
      const store = memorySessionStore(JSON.stringify(session));
      const api = createLocalApi({ store, texts: en, newSeed: () => 1, today: () => 't' }, routes);
      const { body } = await api.handle('GET', '/command-center');
      return (body as { homeChannel: { debt_risk: boolean } }).homeChannel.debt_risk;
    };
    const shortfall = (3 * config.game.advisor.upkeep['3'] - config.game.credits.nexus_subsidy) * sols;
    expect([await risk(shortfall - 1), await risk(shortfall)]).toEqual([true, false]);
  });
});
