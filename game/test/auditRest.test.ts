// Audit findings of 2026-12-22 (docs/superpowers/plans/2026-12-22-audit-todo.md).
import { describe, expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type Session } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import type { GameEvent } from '../src/events.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };
import { act } from '../src/rules/actions.ts';
import { UPLINK_STATION } from '../src/rules/ids.ts';
import { score } from '../src/rules/objectives.ts';
import { trustBreakdown } from '../src/rules/tick.ts';
import { solReport } from '../src/rules/solReport.ts';
import type { GameState } from '../src/state.ts';
import { clickBatcher } from '../../frontend/src/lib/js/clickBatch.ts';
import { assignSeats, seats } from '../../frontend/src/lib/cantinaSeats.ts';
import { build } from './stateHelpers.ts';

async function load(change: (state: GameState, session: Session) => void = () => {}) {
  const session = parseSession(await scenario('phase2'));
  if (!session.run) throw new Error('no run');
  change(session.run.state, session);
  const store = memorySessionStore(JSON.stringify(session));
  const api = createLocalApi({ store, texts: en, newSeed: () => 1, today: () => 't' }, routes);
  const now = async () => {
    const { run } = parseSession(await store.load());
    if (!run) throw new Error('no run');
    return run.state;
  };
  return { api, now, state: session.run.state };
}

describe('C3: a refused Nexus import says why', () => {
  it('does not blame the uplink for a wrong amount', async () => {
    const { api } = await load((s) => {
      build(s, UPLINK_STATION, 1);
    });
    const res = await api.handle('POST', '/colony/nexus/import-compounds', { amount: 0 });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body)).toContain(en.colony.nexus_import_invalid);
  });
});

describe('C5: every refusal has a text', () => {
  const keys = [
    'colony.invalid_tier',
    'colony.error_invalid_ap',
    'colony.unknown_resource',
    'pathdepth.error_invalid_ap',
    'techtree.error_invalid_ap',
  ];
  it.each(keys)('%s', (key) => {
    const [area = '', name = ''] = key.split('.');
    for (const lang of [de, en]) expect((lang as Record<string, Record<string, unknown>>)[area]?.[name]).toBeTruthy();
  });
});

describe('C6: the score weights come from the config', () => {
  it('follows a changed weight', async () => {
    const { state } = await load((s) => (s.resources.trust = 50));
    const weights = config.game.run.score_weights;
    const before = score(state);
    weights.trust_multiplier += 1;
    try {
      expect(score(state)).toBe(before + 50);
    } finally {
      weights.trust_multiplier -= 1;
    }
  });
});

describe('C9: a waiting ship still takes its delivery time', () => {
  it('is not docked before it arrives', async () => {
    const { state } = await load((s) => {
      build(s, 44, 3);
      s.ships = [
        {
          id: 99,
          shipId: 47,
          bay: null,
          state: 'pending',
          statusPoints: 20,
          apSpent: 0,
          deliverAtTick: s.tick + 3,
          pendingUntilTick: s.tick + 5,
        },
      ];
    });
    const result = act(state, { type: 'assignShip', shipId: 99, bay: 1 });
    if (!result.ok) throw new Error(result.error);
    expect(result.state.ships[0]).toMatchObject({ bay: 1, state: 'building', deliverAtTick: state.tick + 3 });
  });
});

describe('C15: the Sol report names new Nexus debt', () => {
  it('shows what upkeep the credits did not cover', async () => {
    const { state } = await load((s) => (s.resources.credits = 0));
    const after = structuredClone(state);
    after.tick += 1;
    after.run.nexusDebt += 40;
    const report = solReport(state, after, (key) => key);
    expect(JSON.stringify(report.groups)).toContain('colony.sol_report_new_debt');
  });
});

describe('U6: the log groups repeated clicks of one Sol', () => {
  it('shows three trainings of one family as one line with their AP', async () => {
    const { api } = await load((s) => {
      const click: GameEvent = {
        tick: s.tick,
        area: 'colony',
        event: 'colony.pathdepth_invested',
        params: { kind: 'family', key: 'drone', ap_spend: 1, level: 0, leveled_up: false },
      };
      s.events = [click, click, click].map((e) => structuredClone(e));
    });
    const { entries } = (await api.handle('GET', '/comm-log')).body as {
      entries: { segments: { value: unknown }[] }[];
    };
    expect(entries).toHaveLength(1);
    expect(entries[0]?.segments[0]?.value).toBe(3);
  });
});

describe('C17: character roles are translated', () => {
  it('has a role text for every character in both languages', () => {
    for (const lang of [de, en]) {
      const roles = (lang as unknown as { characters?: Record<string, string> }).characters ?? {};
      for (const slug of Object.keys(config.characters)) expect(roles[`role_${slug}`], slug).toBeTruthy();
    }
  });
});

describe('C7: cantina seats', () => {
  const figure = (slug: string, met = true) => ({ key: slug, slug, met });

  it('puts the bartender behind the bar and never two figures on one seat', () => {
    const cast = [
      figure('bartender'),
      figure('stranger'),
      figure('smuggler', false),
      figure('gambler'),
      figure('doctor'),
      figure('veteran'),
    ];
    const taken = assignSeats(cast);
    expect(taken.bartender?.kind).toBe('bar');
    expect(taken.stranger?.kind).toBe('corner');
    expect(new Set(Object.values(taken).map((s) => s.id)).size).toBe(Object.keys(taken).length);
  });

  it('keeps the seats while the cast stays the same', () => {
    const cast = [figure('gambler'), figure('doctor')];
    expect(assignSeats(cast)).toEqual(assignSeats([...cast].reverse()));
    expect(seats.length).toBeGreaterThan(cast.length);
  });
});

describe('C8: click batching', () => {
  it('sends quick clicks as one request with their count', async () => {
    const sent: number[] = [];
    const click = clickBatcher((n) => {
      sent.push(n);
      return Promise.resolve();
    }, 5);
    click();
    click();
    click();
    await new Promise((done) => setTimeout(done, 40));
    expect(sent).toEqual([3]);
  });
});

describe('the move badge of the Harvester shows the real yield', () => {
  it('uses the yield the Sol processing pays', async () => {
    const { api } = await load();
    const { body } = await api.handle('GET', '/colony');
    expect((body as { tileYields: unknown }).tileYields).toEqual(config.game.harvester.fresh_yield);
  });
});

describe('T66: ships are no source of trust', () => {
  it('lists only sources that can count', async () => {
    const { state } = await load();
    expect(Object.keys(trustBreakdown(state))).toEqual([
      'base',
      'buildings',
      'research',
      'events',
      'hunger',
      'homesick',
      'channel',
      'nexus',
      'total',
    ]);
  });

  it('still loads a save that has the old source', async () => {
    const session = parseSession(await scenario('phase2'));
    if (!session.run) throw new Error('no run');
    const parts = { base: 50, buildings: 0, research: 0, ships: 0, events: 0, hunger: 0, total: 50 };
    Object.assign(session.run.state, { trustParts: parts });
    expect(parseSession(JSON.stringify(session)).run?.state.trustParts).not.toHaveProperty('ships');
  });
});

describe('T71: the order dialog names the price of a Nexus credit', () => {
  it('sends the Trust it costs and the debt still possible', async () => {
    const { api, state } = await load();
    const { body } = await api.handle('GET', '/hangar');
    const { nexus_debt_fail_threshold: limit } = config.game.run;
    expect(body).toMatchObject({
      creditTrust: config.game.trust.nexus_credit,
      debtLimit: limit,
      debtRoom: limit - state.run.nexusDebt,
    });
  });
});
