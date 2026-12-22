// Every screen and command of the local API in a few scripted situations, frozen as file snapshots
// (test/snapshots/api). After a deliberate change: `npx vitest run test/apiSnapshots.test.ts -u`, review the diff.
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type Session } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { cantinaSol } from '../src/rules/cantina.ts';
import { BAR, COMMAND_CENTER, HANGAR, SCIENCELAB, UPLINK_STATION } from '../src/rules/ids.ts';
import { seat } from '../src/rules/presence.ts';
import type { GameState } from '../src/state.ts';
import { build, hire, openTask } from './stateHelpers.ts';

type Call = [method: string, path: string, body?: object];

const SCREENS = [
  '/colony',
  '/colony/buildings/available',
  '/command-center',
  '/cantina',
  '/hangar',
  '/shell',
  '/sol/remaining-ap',
  '/comm-log',
  '/codex',
  '/techtree',
  '/advisors',
  '/lobby',
  '/settings',
  '/nexus-db',
];

async function scenario(prepare: (state: GameState, session: Session) => void = () => {}) {
  const store = memorySessionStore();
  // Record keys with their parameters, so a wrong cap or price in a message shows.
  const translate = (key: string, params: Record<string, string | number> = {}): string =>
    Object.keys(params).length === 0 ? `⟦${key}⟧` : `⟦${key}|${JSON.stringify(params)}⟧`;
  const deps = { store, texts: {}, translate, newSeed: () => 1, today: () => 'today' };
  const api = () => createLocalApi(deps, routes);
  await api().handle('POST', '/run/new', {});
  const session = parseSession(await store.load());
  if (!session.run) throw new Error('no run');
  prepare(session.run.state, session);
  await store.save(JSON.stringify(session));

  const log: unknown[] = [];
  const call = async ([method, path, body]: Call) => {
    const r = await api().handle(method, path, body);
    log.push({ call: `${method} ${path}`, ...(body ? { body } : {}), status: r.status, answer: r.body });
    return r;
  };
  const current = async () => {
    const run = parseSession(await store.load()).run;
    if (!run) throw new Error('no run');
    return run.state;
  };
  const screens = async () => {
    for (const path of SCREENS) await call(['GET', path]);
  };
  const snapshot = (name: string) =>
    expect(log.map((entry) => JSON.stringify(entry, null, 1)).join('\n') + '\n').toMatchFileSnapshot(
      `./snapshots/api/${name}.snap`,
    );
  return { call, current, screens, snapshot };
}

/** A grown colony: every path building, all three advisors, stock, and a few Sols of guests. */
function grown(state: GameState): void {
  build(state, COMMAND_CENTER, 5);
  for (const [id, tile] of [
    [41, [1, 0]],
    [BAR, [0, 1]],
    [HANGAR, [-1, 1]],
    [SCIENCELAB, [-1, 0]],
    [UPLINK_STATION, [0, -1]],
  ] as const) {
    build(state, id, 3);
    const row = state.buildings.find((b) => b.buildingId === id);
    if (row) Object.assign(row, { tileX: tile[0], tileY: tile[1] });
  }
  for (const advisor of Object.values(config.advisors)) hire(state, advisor.id, 2);
  Object.assign(state.resources, { credits: 20000, regolith: 900, compounds: 200, organics: 200 });
  for (let i = 0; i < 6; i++) {
    state.tick += 1;
    cantinaSol(state);
  }
  seat(state);
}

describe('API answers', () => {
  it('a fresh run', async () => {
    const s = await scenario();
    await s.screens();
    const tile = (await s.current()).tiles.find(
      (t) => t.ring === 2 && !t.isExplored && !t.isScenery && t.eventType === null,
    );
    await s.call(['POST', '/colony/tile/explore', { q: tile?.q, r: tile?.r }]);
    await s.call(['POST', '/colony/tile/explore', { q: 99, r: 99 }]);
    await s.call(['POST', '/colony/building/invest', { building_id: 28, instance_id: 1, ap: 1 }]);
    await s.call(['POST', '/colony/building/repair', { building_id: 28, instance_id: 1 }]);
    await s.call(['GET', '/colony/building/leveldown-preview?building_id=28&instance_id=1']);
    await s.call(['POST', '/advisors/hire', { personell_id: config.advisors.engineer.id }]);
    await s.call(['POST', '/advisors/hire', { personell_id: config.advisors.engineer.id }]);
    await s.call(['POST', '/hint/dismiss', { hint_key: 'hint_1' }]);
    await s.call(['PATCH', '/colony/name', { name: 'Kesh' }]);
    for (let i = 0; i < 4; i++) await s.call(['POST', '/sol/next']);
    await s.screens();
    await s.snapshot('fresh');
  });

  it('a grown colony', async () => {
    const s = await scenario(grown);
    await s.screens();
    const state = await s.current();
    const tile = state.tiles.find((t) => t.eventType?.startsWith('find_') && t.eventType !== 'find_false');
    await s.call(['POST', '/colony/tile/explore', { q: tile?.q, r: tile?.r }]);
    await s.call(['POST', '/colony/tile/deep-scan', { q: tile?.q, r: tile?.r }]);
    await s.call(['POST', '/colony/tile/salvage', { q: tile?.q, r: tile?.r }]);
    await s.call(['POST', '/colony/stipend', { tier: 'medium' }]);
    await s.call(['POST', '/colony/nexus/import-compounds', { amount: 5 }]);
    await s.call(['POST', '/colony/nexus/import-delayed', { resource_id: 3, amount: 20 }]);
    await s.call(['POST', `/advisors/${String(config.advisors.engineer.id)}/promote`]);
    await s.call(['DELETE', `/advisors/${String(config.advisors.engineer.id)}`]);
    for (const offer of state.cantina.offers) {
      await s.call(['POST', `/colony/bar/negotiate/${String(offer.rollKey)}`]);
      await s.call(['POST', `/colony/bar/accept/${String(offer.rollKey)}`]);
    }
    for (const e of state.cantina.encounters)
      await s.call(['POST', `/colony/bar/accept-encounter/${String(e.createdTick)}`]);
    for (const c of state.cantina.concerns) {
      await s.call(['POST', `/colony/bar/concern/${String(c.createdTick)}`, { knowledge_id: 90 }]);
    }
    for (const i of state.cantina.informations) {
      await s.call(['POST', `/colony/bar/information-encounter/${String(i.createdTick)}`, { knowledge_id: 90 }]);
    }
    await s.call(['POST', '/colony/bar/talk-to-bartender', { knowledge_id: 90 }]);
    await s.call(['POST', '/colony/path-depth/character/bartender/invest', { ap: 1 }]);
    await s.call(['POST', '/colony/path-depth/mission_family/exploration/invest', { ap: 1 }]);
    await s.call(['POST', '/colony/hangar/request', { ship_id: 85, consul_ap_spent: 0, use_nexus_credit: false }]);
    await s.call(['POST', '/techtree/research/90/order', { order: 'add', ap: 1 }]);
    await s.call(['POST', '/colony/building/leveldown', { building_id: UPLINK_STATION, instance_id: 1 }]);
    await s.screens();
    await s.snapshot('grown');
  });

  it('a ship on its way', async () => {
    const s = await scenario((state) => {
      grown(state);
      const find = state.tiles.find((t) => t.eventType === 'find_small');
      if (find) Object.assign(find, { isExplored: true, isDeepScanned: true });
    });
    await s.call(['POST', '/colony/hangar/request', { ship_id: 85, consul_ap_spent: 0, use_nexus_credit: false }]);
    for (let i = 0; i < 3; i++) await s.call(['POST', '/sol/next']);
    await s.call(['GET', '/hangar']);
    const ships = (await s.current()).ships;
    await s.call(['POST', '/colony/hangar/assign', { ship_row_id: ships[0]?.id, bay: 1 }]);
    await s.call(['GET', '/hangar']);
    const find = (await s.current()).tiles.find((t) => t.eventType === 'find_small');
    await s.call([
      'POST',
      '/colony/hangar/1/dispatch',
      { mission_key: 'mission_find_salvage', difficulty: 'normal', target: { q: find?.q, r: find?.r } },
    ]);
    await s.call(['POST', '/colony/hangar/1/recall']);
    await s.call(['POST', '/colony/hangar/1/repair']);
    for (let i = 0; i < 6; i++) await s.call(['POST', '/sol/next']);
    await s.call(['GET', '/hangar']);
    await s.call(['GET', '/comm-log']);
    await s.snapshot('flight');
  });

  it('phase 2 under a storm, and the end of the run', async () => {
    const s = await scenario((state) => {
      grown(state);
      state.run.phase = 2;
      state.run.phase2StartTick = state.tick;
      openTask(state, 'task_nexus_delivery', 6);
      openTask(state, 'task_nexus_repayment', 8);
      openTask(state, 'task_engineering_output', 32);
      state.events.push({ tick: state.tick, event: 'encounter.storm_warning', area: 'encounter' });
    });
    await s.screens();
    await s.call(['POST', '/colony/building/secure', { building_id: COMMAND_CENTER, instance_id: 1 }]);
    await s.call(['POST', '/colony/nexus/deliver']);
    await s.call(['POST', '/colony/nexus/repay']);
    for (let i = 0; i < 4; i++) await s.call(['POST', '/sol/next']);
    await s.screens();
    const lobby = await s.call(['GET', '/lobby']);
    const id = (lobby.body as { active: { id?: number } | null }).active?.id ?? 1;
    await s.call(['POST', `/lobby/${String(id)}/abandon`]);
    await s.call(['GET', `/run/${String(id)}/result`]);
    await s.call(['GET', '/lobby']);
    await s.snapshot('phase2');
  });
  it('every kind of log entry', async () => {
    const s = await scenario((state) => {
      state.tick = 9;
      const entry = (event: string, params: Record<string, unknown> = {}, tick = 8) => {
        state.events.push({ tick, event, area: event.split('.')[0] ?? 'colony', params });
      };
      entry('colony.building_placed', { building_id: 41, instance_id: 1 });
      entry('colony.building_invested', {
        building_id: 28,
        instance_id: 1,
        ap_spend: 1,
        level_up: false,
        new_level: 1,
      });
      entry('colony.building_invested', { building_id: 28, instance_id: 1, ap_spend: 2, level_up: true, new_level: 2 });
      entry('colony.building_repaired', { building_id: 28, instance_id: 1, status_points: 20, max_status_points: 20 });
      entry('techtree.advisor_hired', { advisor_type: 'engineer', credits_cost: 100 });
      entry('knowledge.bonus_breakthrough', { source: 'mechanic', knowledge_key: 'geology', level: 1, ap_invested: 2 });
      entry('knowledge.bonus_lapsed', {
        source: 'data_sweep',
        knowledge_key: 'geology',
        ap_forfeited: 2,
        block_reason: 'max_level',
      });
      entry('knowledge.bonus_breakthrough', {
        source: 'nobody',
        knowledge_key: 'geology',
        level: 2,
        leveled_up: true,
        ap_invested: 1,
        ap_forfeited: 1,
        block_reason: 'gate',
      });
      for (const event of [
        'colony.tile_explored',
        'colony.tile_explored',
        'colony.tile_deep_scanned',
        'colony.tile_salvaged',
        'colony.renamed',
        'trade.merchant_purchase',
        'merchant.visit',
        'encounter.storm_warning',
        'encounter.instability_triggered',
        'encounter.plague_triggered',
        'colony.unknown_thing',
      ]) {
        entry(event);
      }
      entry('colony.tile_salvaged', { completed: true });
      entry('encounter.storm_resolved', { counts: { abgewehrt: 1, beschaedigt: 2, kritisch: 0 } });
      entry('techtree.level_down', { entity_type: 'building', tech_id: 28, new_level: 0 });
      entry('techtree.level_down', { entity_type: 'knowledge', entity_name: 'knowledge_geology', new_level: 1 });
      entry('colony.passive_credits', { total: 40 });
      entry('colony.stipend_purchased', { tier: 'small', cost: 100 });
      entry('hangar.mission_completed', { mission_key: 'mission_supply_run' });
      entry('hangar.mission_failed', { mission_key: 'mission_supply_run', find_missing: true });
      entry('hangar.mission_aborted', { mission_key: 'mission_supply_run' });
    });
    await s.call(['GET', '/comm-log']);
    await s.call(['GET', '/comm-log?tab=colony']);
    await s.call(['GET', '/codex']);
    await s.call(['GET', '/shell']);
    await s.snapshot('log');
  });

  it('refusals and their messages', async () => {
    const poor = await scenario((state) => {
      grown(state);
      Object.assign(state.resources, { credits: 0, regolith: 0, compounds: 0, organics: 0 });
      state.apUsed = { tick: state.tick, amount: 999 };
      state.ships.push({
        id: 1,
        shipId: 85,
        bay: 1,
        state: 'docked',
        statusPoints: 1,
        apSpent: 0,
        deliverAtTick: null,
        pendingUntilTick: null,
      });
    });
    const calls: Call[] = [
      ['POST', '/colony/tile/explore', { q: 2, r: 0 }],
      ['POST', '/colony/tile/deep-scan', { q: 2, r: 0 }],
      ['POST', '/colony/building/place', { building_id: 46, q: 1, r: -1 }],
      ['POST', '/colony/building/place', { building_id: 9999, q: 1, r: -1 }],
      ['POST', '/colony/building/invest', { building_id: 28, instance_id: 1, ap: 1 }],
      ['POST', '/colony/building/repair', { building_id: 28, instance_id: 1 }],
      ['POST', '/colony/stipend', { tier: 'small' }],
      ['POST', '/colony/nexus/import-delayed', { resource_id: 3, amount: 5 }],
      ['POST', '/colony/hangar/request', { ship_id: 37, consul_ap_spent: 0, use_nexus_credit: false }],
      ['POST', '/colony/hangar/request', { ship_id: 85, consul_ap_spent: 5, use_nexus_credit: false }],
      ['POST', '/colony/hangar/request', { ship_id: 85, consul_ap_spent: 0, use_nexus_credit: false }],
      ['POST', '/colony/hangar/1/dispatch', { mission_key: 'mission_supply_run', difficulty: 'easy' }],
      ['POST', '/colony/hangar/1/dispatch', { mission_key: 'nothing', difficulty: 'easy' }],
      ['POST', '/colony/hangar/2/dispatch', { mission_key: 'mission_supply_run', difficulty: 'easy' }],
      ['POST', '/colony/path-depth/mission_family/exploration/invest', { ap: 1 }],
      ['POST', '/colony/path-depth/character/bartender/invest', { ap: 3 }],
      ['POST', '/colony/bar/talk-to-bartender', { knowledge_id: 1 }],
      ['POST', '/techtree/research/90/order', { order: 'add', ap: 1 }],
    ];
    for (const c of calls) await poor.call(c);
    await poor.call(['GET', '/hangar']);
    await poor.call(['GET', '/cantina']);
    await poor.snapshot('refusals');
  });
  const CONCERNS = [
    ['smuggler', 'information_broker', 'founder'],
    ['mechanic', 'doctor', 'prospector'],
    ['mercenary', 'stranger', 'preacher'],
  ];

  it.each(CONCERNS.map((slugs, i) => [i, slugs] as const))('concerns, set %i', async (i, slugs) => {
    const s = await scenario((state) => {
      grown(state);
      const { tick } = state;
      state.cantina.concerns = slugs.map((slug, n) => ({
        slug,
        createdTick: 100 + n,
        expiresTick: tick + 2,
        resolved: false,
      }));
      state.cantina.cast = { tick, size: 3, figures: slugs.map((_, n) => `concern_${String(100 + n)}`) };
    });
    await s.call(['GET', '/cantina']);
    for (let n = 0; n < slugs.length; n++) {
      await s.call(['POST', `/colony/bar/concern/${String(100 + n)}`, { knowledge_id: 90 }]);
    }
    await s.call(['GET', '/cantina']);
    await s.snapshot(`concerns-${String(i)}`);
  });

  it('both informants and a locked conversation option', async () => {
    const s = await scenario((state) => {
      grown(state);
      const { tick } = state;
      state.cantina.informations = [
        { slug: 'veteran', outcome: 'knowledge_boost', createdTick: 200, expiresTick: tick + 2, resolved: false },
        { slug: 'ai_researcher', outcome: 'nav_discount', createdTick: 201, expiresTick: tick + 2, resolved: false },
      ];
      state.cantina.cast = { tick, size: 2, figures: ['information_200', 'information_201'] };
    });
    await s.call(['GET', '/cantina']);
    await s.call(['POST', '/colony/bar/talk-to-bartender', { knowledge_id: 1 }]);
    await s.call(['POST', '/colony/bar/information-encounter/200', { knowledge_id: 1 }]);
    await s.call(['POST', '/colony/bar/information-encounter/200', { knowledge_id: 90 }]);
    await s.call(['POST', '/colony/bar/information-encounter/201']);
    await s.call(['POST', '/colony/path-depth/character/bartender/invest', { ap: 3 }]);
    await s.snapshot('informants');
  });

  it('a senior trader hears of the next merchant visit', async () => {
    const s = await scenario((state) => {
      grown(state);
      for (const a of state.advisors) a.rank = 3;
      state.merchant.visits = [];
    });
    for (let i = 0; i < 16; i++) {
      await s.call(['GET', '/cantina']);
      await s.call(['POST', '/sol/next']);
    }
    await s.call(['POST', '/colony/merchant/buy/99999']);
    await s.snapshot('merchant');
  });
  it('building: place, level up and what stops it', async () => {
    const nearlyDone = (state: GameState, id: number, level: number, apSpent: number, tile: [number, number]) => {
      build(state, id, level);
      const row = state.buildings.find((b) => b.buildingId === id);
      if (row) Object.assign(row, { apSpent, tileX: tile[0], tileY: tile[1] });
    };
    const s = await scenario((state) => {
      build(state, COMMAND_CENTER, 5);
      nearlyDone(state, 41, 1, 0, [1, 0]);
      nearlyDone(state, BAR, 0, 3, [0, 1]);
      Object.assign(state.resources, { regolith: 900, compounds: 200 });
      hire(state, config.advisors.engineer.id, 3);
    });
    await s.call(['POST', '/colony/building/invest', { building_id: BAR, instance_id: 1, ap: 1 }]);
    await s.call(['POST', '/colony/building/invest', { building_id: COMMAND_CENTER, instance_id: 1, ap: 9 }]);
    await s.call(['POST', '/colony/building/place', { building_id: HANGAR, q: -1, r: 1 }]);
    await s.call(['POST', '/colony/building/place', { building_id: SCIENCELAB, q: -1, r: 0 }]);
    const regolith = (await s.current()).tiles.find((t) => t.tileType.startsWith('regolith_') && !t.eventType);
    await s.call(['POST', '/colony/tile/explore', { q: regolith?.q, r: regolith?.r }]);
    await s.call(['POST', '/colony/building/place', { building_id: 27, q: regolith?.q, r: regolith?.r }]);
    await s.call(['POST', '/sol/next']);
    await s.screens();
    await s.snapshot('building');
  });

  it('building: level up of the command center and a research level', async () => {
    const s = await scenario((state) => {
      build(state, 41, 1);
      const bio = state.buildings.find((b) => b.buildingId === 41);
      if (bio) Object.assign(bio, { tileX: 1, tileY: 0 });
      const cc = state.buildings.find((b) => b.buildingId === COMMAND_CENTER);
      if (cc) cc.apSpent = 7;
      build(state, SCIENCELAB, 1);
      hire(state, config.advisors.engineer.id, 1);
      state.resources.regolith = 900;
      state.knowledge.push({ researchId: 90, level: 0, apSpent: 3, statusPoints: 20 });
    });
    await s.call(['POST', '/colony/building/invest', { building_id: COMMAND_CENTER, instance_id: 1, ap: 1 }]);
    await s.call(['POST', '/techtree/research/90/order', { order: 'add', ap: 2 }]);
    await s.call(['POST', '/techtree/research/90/order', { order: 'levelup' }]);
    await s.call(['GET', '/techtree']);
    await s.snapshot('levelup');
  });
  it('commands that succeed only with the right preparation', async () => {
    const ship = (id: number, bay: number | null, statusPoints: number, state: 'docked' | 'pending') => ({
      id,
      shipId: 85,
      bay,
      state,
      statusPoints,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: state === 'pending' ? 99 : null,
    });
    const s = await scenario((state) => {
      build(state, COMMAND_CENTER, 5);
      for (const [id, tile] of [
        [41, [1, 0]],
        [BAR, [0, 1]],
      ] as const) {
        build(state, id, 3);
        Object.assign(state.buildings.find((b) => b.buildingId === id) ?? {}, { tileX: tile[0], tileY: tile[1] });
      }
      for (const advisor of Object.values(config.advisors)) hire(state, advisor.id, 1);
      for (const a of state.advisors) a.activeTicks = 500;
      Object.assign(state.resources, { credits: 20000, regolith: 900, compounds: 200, organics: 200 });
      const find = state.tiles.find((t) => t.eventType === 'find_small');
      if (find) Object.assign(find, { isExplored: true, isDeepScanned: true });
      const { tick } = state;
      const offer = { expiresTick: tick + 3, accepted: false, resolved: false, endsTick: null };
      state.cantina.encounters = [
        { createdTick: 300, type: 'wager', giveResourceId: 3, giveAmount: 15, winChance: 0.45, creditsAmount: 80 },
        { createdTick: 301, type: 'auction', giveResourceId: 4, giveAmount: 10, winChance: null, creditsAmount: 90 },
        {
          createdTick: 302,
          type: 'contract',
          giveResourceId: null,
          giveAmount: null,
          winChance: null,
          creditsAmount: 20,
        },
      ].map(
        (e) =>
          ({
            ...offer,
            durationTicks: e.type === 'contract' ? 3 : null,
            ...e,
          }) as (typeof state.cantina.encounters)[number],
      );
      state.merchant.visits = [
        { tickStart: tick, tickEnd: tick + 2, visited: true, items: [{ type: 'repair_kit', cost: 100, sold: false }] },
      ];
      state.cantina.cast = { tick, size: 4, figures: ['merchant', 'encounter_300', 'encounter_301', 'encounter_302'] };
      state.cantina.relationships = [{ character: 'bartender', level: 5, apSpent: 0 }];
    });
    const find = (await s.current()).tiles.find((t) => t.eventType === 'find_small');
    await s.call(['POST', '/colony/tile/salvage', { q: find?.q, r: find?.r }]);
    await s.call(['POST', `/advisors/${String(config.advisors.engineer.id)}/promote`]);
    for (const id of [300, 301, 302]) await s.call(['POST', `/colony/bar/accept-encounter/${String(id)}`]);
    await s.call(['POST', '/colony/bar/talk-to-bartender', { knowledge_id: 90 }]);
    await s.call(['POST', `/colony/merchant/buy/${String((await s.current()).tick * 10)}`]);
    await s.snapshot('successes');

    const h = await scenario((state) => {
      build(state, COMMAND_CENTER, 5);
      build(state, HANGAR, 3);
      state.ships.push(ship(1, null, 20, 'pending'), ship(2, 1, 5, 'docked'));
      for (const advisor of Object.values(config.advisors)) hire(state, advisor.id, 3);
      state.nextShipId = 3;
      const regolith = state.tiles.find((t) => t.tileType.startsWith('regolith_') && !t.eventType);
      if (regolith) regolith.isExplored = true;
      state.knowledge.push({ researchId: 90, level: 0, apSpent: 99, statusPoints: 20 });
      build(state, SCIENCELAB, 3);
    });
    const regolith = (await h.current()).tiles.find((t) => t.tileType.startsWith('regolith_') && !t.eventType);
    await h.call(['POST', '/colony/building/place', { building_id: 27, q: regolith?.q, r: regolith?.r }]);
    await h.call(['POST', '/colony/hangar/assign', { ship_row_id: 1, bay: 2 }]);
    await h.call(['POST', '/colony/hangar/1/repair']);
    await h.call(['POST', '/techtree/research/90/order', { order: 'levelup' }]);
    await h.snapshot('successes-hangar');
  });
});
