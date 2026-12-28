// The cantina screen and its commands over the local API, with a built bar. Fixed expectations; the long
// recordings (apiCantina*) check the same screens along whole runs.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import { cantinaSol } from '../src/rules/cantina.ts';
import { levelOf } from '../src/rules/economy.ts';
import { seat } from '../src/rules/presence.ts';
import { BAR } from '../src/rules/ids.ts';
import type { GameState } from '../src/state.ts';
import { build } from './stateHelpers.ts';

type Body = Record<string, unknown>;

/** A run with a level-3 bar, run through some Sols so that guests and events have come. */
async function withBar() {
  const store = memorySessionStore();
  const deps = { store, texts: {}, newSeed: () => 1, today: () => 'today' };
  await createLocalApi(deps, routes).handle('POST', '/run/new', {});
  const session = parseSession(await store.load());
  if (!session.run) throw new Error('no run');
  const state: GameState = session.run.state;
  build(state, BAR, 3);
  for (let i = 0; i < 6; i++) {
    state.tick += 1;
    cantinaSol(state);
  }
  state.merchant.visits.push({
    tickStart: state.tick,
    tickEnd: state.tick + 2,
    visited: false,
    items: [{ type: 'repair_kit', cost: 100, sold: false }],
  });
  seat(state);
  state.resources.credits = 5000;
  state.resources.regolith = 500;
  await store.save(JSON.stringify(session));
  const api = () => createLocalApi(deps, routes);
  const get = async (path: string) => (await api().handle('GET', path)).body as Body;
  const post = async (path: string, body: object = {}) => {
    const r = await api().handle('POST', path, body);
    return { status: r.status, body: r.body as Body };
  };
  const current = async () => {
    const run = parseSession(await store.load()).run;
    if (!run) throw new Error('no run');
    return run.state;
  };
  /** Changes the saved run. */
  const change = async (edit: (state: GameState) => void) => {
    const saved = parseSession(await store.load());
    if (!saved.run) throw new Error('no run');
    edit(saved.run.state);
    await store.save(JSON.stringify(saved));
  };
  return { get, post, current, change };
}

describe('cantina screen', () => {
  it('shows the bar level, the guests of the Sol and the merchant items', async () => {
    const { get, current } = await withBar();
    const screen = await get('/cantina');
    const state = await current();
    expect(screen['barLevel']).toBe(levelOf(state, BAR));
    expect(screen['currentSol']).toBe(state.tick + 1);
    expect(Array.isArray(screen['offers'])).toBe(true);
    const cast = state.cantina.cast?.figures ?? [];
    const shown = state.cantina.offers.filter(
      (o) =>
        !o.accepted &&
        o.expiresTick > state.tick &&
        cast.includes(o.fromMerchant ? 'merchant' : `offer_${String(o.rollKey)}`),
    );
    expect((screen['offers'] as { id: number }[]).map((o) => o.id)).toEqual(shown.map((o) => o.rollKey));
    expect(screen).toHaveProperty('relationships');
    expect(screen).toHaveProperty('bartender');
  });
});

describe('what a guest asks for is on screen before the player agrees', () => {
  const ask = async (slug: string) => {
    const bar = await withBar();
    await bar.change((state) => {
      const at = state.tick;
      state.cantina.concerns = [{ createdTick: at, slug, expiresTick: at + 2, resolved: false }];
      state.cantina.encounters = [
        {
          createdTick: at,
          type: 'wager',
          giveResourceId: 3,
          giveAmount: 30,
          winChance: 0.45,
          creditsAmount: 330,
          durationTicks: null,
          expiresTick: at + 2,
          accepted: false,
          resolved: false,
          endsTick: null,
        },
      ];
      state.cantina.cast = { tick: at, size: 9, figures: [`concern_${String(at)}`, `encounter_${String(at)}`] };
      state.resources.compounds = 100;
    });
    return bar;
  };

  it('the stake of the nameless figure is the one that is taken, with its chance', async () => {
    const { get, post, current } = await ask('stranger');
    const screen = await get('/cantina');
    const stake = screen['concernStake'] as { resource_id: number; amount: number };
    expect(stake.resource_id).toBe(4);
    expect(screen['concernChance']).toBe(35);
    const { id } = screen['concern'] as { id: number };
    expect((await post(`/colony/bar/concern/${String(id)}`)).status).toBe(200);
    expect((await current()).resources.compounds).toBe(100 - stake.amount);
  });

  it('a sure thing shows no chance, a wager shows its chance and AP', async () => {
    const screen = await (await ask('doctor')).get('/cantina');
    expect(screen['concernStake']).toBeNull();
    expect(screen['concernChance']).toBeNull();
    expect(screen['encounter']).toMatchObject({ win_percent: 45, ap_cost: 1 });
  });
});

describe('cantina commands', () => {
  it('accepting an offer books the trade and answers with the new stock', async () => {
    const { get, post, current } = await withBar();
    const state = await current();
    const cast = state.cantina.cast?.figures ?? [];
    const offer = state.cantina.offers.find((o) => !o.accepted && cast.includes(`offer_${String(o.rollKey)}`));
    if (!offer) throw new Error('no open offer');
    await get('/cantina');
    const r = await post(`/colony/bar/accept/${offer.rollKey}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ give_resource_id: offer.giveResourceId, give_amount: offer.giveAmount });
    expect((await current()).cantina.offers.find((o) => o.rollKey === offer.rollKey)?.accepted).toBe(true);
    expect((await post(`/colony/bar/accept/${offer.rollKey}`)).status).toBe(422);
  });

  it('an offer that is not there is refused', async () => {
    const { post } = await withBar();
    expect((await post('/colony/bar/accept/987654')).status).toBe(422);
    expect((await post('/colony/bar/negotiate/987654')).status).toBeGreaterThanOrEqual(400);
  });

  it('the bartender needs a knowledge to advise', async () => {
    const { post } = await withBar();
    expect((await post('/colony/bar/talk-to-bartender', {})).status).toBe(422);
  });

  it('a conversation with Tomas spends one AP and reports the relationship', async () => {
    const { post, current } = await withBar();
    const used = (await current()).apUsed;
    expect(used.amount).toBe(0);
    const r = await post('/colony/path-depth/character/bartender/invest', { ap: 1 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ level: 1, leveled_up: true, ap_spend: 0 });
    const state = await current();
    expect(state.apUsed).toEqual({ tick: state.tick, amount: 1 });
  });

  it('the merchant visit opens, sells once and refuses the second purchase', async () => {
    const { post, current } = await withBar();
    const tick = (await current()).tick;
    expect((await post(`/colony/merchant/visit/${String(tick)}/open`)).status).toBe(200);
    expect((await current()).merchant.visits[0]?.visited).toBe(true);
    const r = await post(`/colony/merchant/buy/${String(tick * 10)}`);
    expect(r.status).toBe(200);
    expect((await current()).merchant.visits[0]?.items[0]?.sold).toBe(true);
    expect(r.body['credits']).toBe((await current()).resources.credits);
    expect((await post(`/colony/merchant/buy/${String(tick * 10)}`)).status).toBe(422);
  });
});

describe('cantina lines', () => {
  it('sends the wording of the Sol for every trading guest', async () => {
    const { get } = await withBar();
    const lines = (await get('/cantina'))['lines'] as Record<string, { key: string; unlocked: string | null }>;
    expect(lines['bar_trade_flavor_mechanic']).toEqual({ key: 'colony.bar_trade_flavor_mechanic', unlocked: null });
  });

  it.each([de, en])('every variant of a request has its matching outcome', (lang) => {
    const colony: Record<string, unknown> = lang.colony;
    const variants = Object.keys(colony).filter((key) => /^bar_concern_.*_intro_/.test(key));
    for (const key of variants) {
      expect(colony).toHaveProperty(key.replace('_intro_', '_success_'));
      const failure = key.replace(/_intro_.*/, '_failure');
      if (failure in colony) expect(colony).toHaveProperty(key.replace('_intro_', '_failure_'));
    }
  });
});
