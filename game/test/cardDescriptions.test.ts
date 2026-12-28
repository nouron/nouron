import { expect, it } from 'vitest';
import {
  advisorArchive,
  advisorEffects,
  buildingArchive,
  buildingEffects,
  knowledgeArchive,
  knowledgeEffects,
  shipArchive,
  shipFacts,
  trainingEffects,
} from '../src/api/gains.ts';
import { translator } from '../src/api/i18n.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };
import {
  BAR,
  BIO_FACILITY,
  COMMAND_CENTER,
  HANGAR,
  HOUSING,
  INFIRMARY,
  SCIENCELAB,
  SECURITY_HUB,
  TRADING_POST,
  UPLINK_STATION,
} from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';

// A card shows the same factual text wherever it opens; the narrative text belongs to the data archive.
const api = () => {
  const session = {
    run: { id: 1, state: newRun(501n), name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  return createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (key: string) => `⟦${key}⟧`,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
};

it('techtree cards use the factual text, the archive the narrative one', async () => {
  const text = JSON.stringify((await api().handle('GET', '/techtree', null)).body);
  expect(text).toContain('⟦buildings.harvester_desc⟧');
  expect(text).not.toContain('desc_techs_harvester');
  const archive = JSON.stringify((await api().handle('GET', '/nexus-db', null)).body);
  expect(archive).toContain('⟦techtree.desc_techs_harvester⟧');
  expect(archive).not.toContain('⟦buildings.harvester_desc⟧');
});

type Item = {
  key: string;
  workplaces?: number;
  tier_label?: string | null;
  effects?: unknown;
  unlocks_now?: unknown;
  unlocks_next?: unknown;
  description: string;
};

it('a building card gets the same facts from the colony and from the techtree', async () => {
  const tree = (await api().handle('GET', '/techtree', null)).body as { phases: { items: Item[] }[] };
  const fromTree = tree.phases.flatMap((p) => p.items).find((i) => i.key === 'building_harvester');
  const colony = (await api().handle('GET', '/colony', null)).body as {
    buildings: (Item & { building_key: string })[];
  };
  const fromColony = colony.buildings.find((b) => b.building_key === 'building_harvester');
  expect(fromTree && fromColony).toBeTruthy();
  for (const field of ['workplaces', 'tier_label', 'effects', 'unlocks_now', 'unlocks_next', 'description'] as const) {
    expect(fromTree?.[field], field).toEqual(fromColony?.[field]);
  }
});

it('a ship in the hangar carries the same factual text and requirement as its techtree card', async () => {
  const state = newRun(501n);
  const hangar = {
    buildingId: 44,
    instanceId: 1,
    level: 3,
    statusPoints: 20,
    apSpent: 0,
    tileX: null,
    tileY: null,
    pendingUntilTick: null,
    placedAtTick: 0,
    outageUntilTick: null,
    apCapTick: null,
    apCapSpent: 0,
  };
  state.buildings.push(hangar);
  state.ships.push({
    id: 1,
    shipId: 37,
    bay: 1,
    state: 'docked',
    statusPoints: 14,
    apSpent: 0,
    deliverAtTick: null,
    pendingUntilTick: null,
  });
  state.nextShipId = 2;
  const session = {
    run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  const local = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (k: string) => `⟦${k}⟧`,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  const body = (await local.handle('GET', '/hangar', null)).body as {
    slots: { ship: { description: string; required_list: string[] } | null }[];
  };
  const ship = body.slots.find((s) => s.ship)?.ship;
  expect(ship?.description).toBe('⟦ships.corvette_desc⟧');
  expect(ship?.required_list).toHaveLength(1);
});

it('the techtree counts the placed instances, the colony row brings the facts of each one', async () => {
  const state = newRun(501n);
  const first = state.buildings.find((b) => b.buildingId === HOUSING);
  if (!first) throw new Error('a new run starts with housing');
  state.buildings.push({ ...first, instanceId: 2, level: 3, tileX: 1, tileY: 1 });
  const session = {
    run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
    profile: emptyProfile(),
  };
  const local = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify(session)),
      texts: {},
      translate: (k: string, p?: object) => `${k}${JSON.stringify(p ?? {})}`,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  type Row = Item & { building_id: number; instance_id: number; level: number };
  const tree = (await local.handle('GET', '/techtree', null)).body as {
    phases: { items: { id: number; type: string; instance_count: number }[] }[];
  };
  const card = tree.phases.flatMap((p) => p.items).find((i) => i.type === 'building' && i.id === HOUSING);
  expect(card?.instance_count).toBe(2);
  expect(card).not.toHaveProperty('instances');
  const colony = (await local.handle('GET', '/colony', null)).body as { buildings: Row[] };
  const rows = colony.buildings.filter((b) => b.building_id === HOUSING);
  expect(rows.map((b) => b.level)).toEqual([1, 3]);
  expect(rows.map((b) => b.effects)).toMatchObject([[{ now: '8', gain: '+8' }], [{ now: '24', gain: '' }]]);
});

// One line per effect: what the building gives in total, in brackets what one more level adds. Values come from the config.
it('a level shows what it gives and what the next one adds', () => {
  const t = (key: string) => key.replace('techtree.gain_', '');
  const at = (id: number, level: number) => {
    const { effects, unlocks_now, unlocks_next } = buildingEffects(id, level, t);
    const lines = effects.map((e) => [e.label, `${e.now}${e.gain && ` (${e.gain})`}`.trim()]);
    return { ...(Object.fromEntries(lines) as Record<string, string>), unlocks_now, unlocks_next };
  };
  expect(at(HOUSING, 1)).toEqual({ colonists: '8 (+8)', unlocks_now: [], unlocks_next: [] });
  expect(at(HOUSING, 3), 'nothing beyond the last level').toMatchObject({ colonists: '24' });
  expect(at(HOUSING, 0), 'a construction site').toMatchObject({ colonists: '(+8)' });
  expect(at(BIO_FACILITY, 1)).toMatchObject({ organics: '16 (+20)' });
  expect(at(UPLINK_STATION, 1)).toMatchObject({
    credits: '45 (+45)',
    free_scan: '(+1)',
    import_time: '5 (−1)',
    unlocks_now: ['nexus_import'],
  });
  expect(at(UPLINK_STATION, 0), 'a figure is no plus').toMatchObject({ import_time: '(5)' });
  expect(at(UPLINK_STATION, 3)).toMatchObject({ import_time: '3' });
  expect(at(TRADING_POST, 1)).toMatchObject({ trade_bar: '12 %', trade_merchant: '(+12 %)' });
  // Colonists of the command center do not grow with it, the rest does.
  expect(at(COMMAND_CENTER, 1)).toMatchObject({
    colonists: '10',
    advisor_slots: '1 (+1)',
    fields: '6 (+3)',
    building_level: '1 (+1)',
    knowledge_level: '3',
    path_buildings: '(+1)',
  });
  expect(at(COMMAND_CENTER, 1).unlocks_next).toContain('nexus_credit');
  expect(at(COMMAND_CENTER, 3)).toMatchObject({ knowledge_level: '3 (+1)' });
  // Smaller is better: a total first, then what each level takes off.
  expect(at(INFIRMARY, 1)).toMatchObject({ illness_risk: '−8 % (−8)' });
  expect(at(INFIRMARY, 3)).toMatchObject({ illness_risk: '−24 %' });
  expect(at(SCIENCELAB, 2)).toMatchObject({ knowledge_ap: '(−1)' });
  expect(at(SECURITY_HUB, 1), 'only the first level protects').toMatchObject({
    storm_damage: '−25 %',
    trust_loss: '−1',
  });
  expect(at(BAR, 1)).toMatchObject({
    trust: '2 (+2)',
    bar_offers: '2 (+1)',
    bar_duration: '2 (+1)',
    bar_encounter: '20 % (+8)',
    bar_concern: '10 % (+4)',
    bar_stakes: 'techtree.value_rising',
    unlocks_next: [],
  });
  expect(at(BAR, 0), 'nothing grows before the first level').not.toHaveProperty('bar_stakes');
  expect(at(BAR, 2).unlocks_next).toEqual(['long_talks']);
  expect(at(BAR, 3)).toMatchObject({ bar_stakes: 'techtree.value_highest' });
  expect(at(HANGAR, 0)).toMatchObject({ training: '(2)' });
  expect(at(HANGAR, 1)).toMatchObject({ bays: '1 (+1)', training: '2 (+2)', training_kinds: '2 (+2)' });
  expect(at(HANGAR, 1).unlocks_next).toContain('find_large');
  expect(at(HANGAR, 3)).toMatchObject({ training: '5', training_kinds: '5' });
});

const plain = (key: string) => (key === 'techtree.decimal_mark' ? ',' : key.replace('techtree.gain_', ''));
const read = ({ effects }: { effects: { label: string; now: string; gain: string }[] }) =>
  Object.fromEntries(effects.map((e) => [e.label, `${e.now}${e.gain && ` (${e.gain})`}`.trim()]));

it('knowledge, advisors, ships and trainings say what they give in the same form', () => {
  const knowledge = (key: Parameters<typeof knowledgeEffects>[0], level: number) => knowledgeEffects(key, level, plain);
  // Totals, not the step of the level alone; trust and the missions belong to it.
  expect(read(knowledge('agronomy', 2))).toEqual({ trust: '2 (+1)', agrardom_organics: '3 (+2)' });
  expect(read(knowledge('construction', 1))).toMatchObject({ large_builds: '(−1)' });
  expect(read(knowledge('cartography', 3))).toMatchObject({ long_missions: '−1', free_explore: '(+1)' });
  expect(read(knowledge('defense', 5))).toMatchObject({ storm_risk: '−20 %', mission_chance: '12 %' });
  expect(read(knowledge('trade', 2))).toMatchObject({
    bar_offers: '1 (+1)',
    trade_advantage: '5 % (+3)',
    negotiate: '3 % (+2)',
  });
  expect(knowledge('defense', 0).unlocks_next).toEqual(['missions.mission_perimeter_patrol_name']);
  expect(knowledge('cartography', 2).unlocks_next).toEqual(['missions.mission_long_range_expedition_name']);

  expect(read(advisorEffects('engineer', 2, plain))).toEqual({ ap: '1 (+1)', cap_building: '3' });
  expect(read(advisorEffects('engineer', 0, plain)), 'the cap exists without him').toMatchObject({
    ap: '(+1)',
    cap_building: '1 (+1)',
  });
  expect(read(advisorEffects('pilot', 1, plain))).toMatchObject({ mission_chance: '5 % (+5)' });
  expect(read(advisorEffects('trader', 1, plain))).toMatchObject({
    ship_discount: '150 (+30)',
    trade_bar: '10 % (+10)',
    negotiate: '60 % (+5)',
    bar_guests: '1 (+1)',
  });
  expect(read(shipFacts('drone', plain))).toEqual({ ship_price: '300', ship_delivery: '1', ship_wear: '1,5' });
  expect(shipFacts('corvette', plain).unlocks_now).toContain('missions.mission_salvage_sweep_name');
  expect(shipFacts('drone', plain).unlocks_now.slice(-2)).toEqual(['find_small', 'find_medium']);
  expect(read(trainingEffects(0, plain))).toEqual({ mission_yield: '(+5 %)' });
  expect(read(trainingEffects(5, plain))).toEqual({ mission_yield: '25 %' });
});

it('without a lab a knowledge card keeps the next level to itself', async () => {
  const tree = (await api().handle('GET', '/techtree', null)).body as {
    phases: { items: { type: string; effects?: { gain: string }[]; unlocks_next?: string[] }[] }[];
  };
  const items = tree.phases.flatMap((p) => p.items).filter((i) => i.type === 'research');
  expect(items.length).toBeGreaterThan(0);
  for (const i of items) {
    expect(i.effects?.filter((e) => e.gain)).toEqual([]);
    expect(i.unlocks_next).toEqual([]);
  }
});

it('the data archive lists every effect for every level, the encounters with their amounts', async () => {
  const { buildings } = (await api().handle('GET', '/nexus-db', null)).body as {
    buildings: {
      key: string;
      max_level: number;
      effects: { label: string; values: string[] }[];
      levels: { unlocks: string[] }[];
    }[];
  };
  const bar = buildings.find((b) => b.key === 'building_bar');
  const values = (key: string) => bar?.effects.find((e) => e.label === `⟦nexusdb.gain_${key}⟧`)?.values;
  expect(values('bar_encounter')).toEqual(['20 %', '28 %', '36 %']);
  expect(values('wager_payout')).toEqual(['330', '440', '550']);
  expect(values('bar_stakes'), 'the card says it in one word, the archive in numbers').toBeUndefined();
  expect(bar?.levels.map((l) => l.unlocks.length)).toEqual([2, 0, 1]);
  for (const b of buildings) for (const e of b.effects) expect(e.values).toHaveLength(b.max_level);
});

// Every bonus needs its words in both languages, short for the card and long for the archive.
it('every effect has its texts in German and English', () => {
  for (const texts of [de, en]) {
    const t = translator(texts);
    for (const { id, max_level } of Object.values(config.buildings)) {
      const shown = Array.from({ length: max_level + 1 }, (_, level) => buildingEffects(id, level, t));
      expect(JSON.stringify([shown, buildingArchive(id, max_level, t)])).not.toMatch(/(techtree|nexusdb)\./);
    }
    const others = [
      ...(Object.keys(config.knowledge) as (keyof typeof config.knowledge)[]).flatMap((key) => [
        ...[0, 1, 2, 3, 4, 5].map((level) => knowledgeEffects(key, level, t)),
        knowledgeArchive(key, t),
      ]),
      ...(['engineer', 'scientist', 'pilot', 'trader'] as const).flatMap((key) => [
        ...[0, 1, 2, 3].map((rank) => advisorEffects(key, rank, t)),
        advisorArchive(key, t),
      ]),
      ...(['drone', 'freighter', 'corvette'] as const).flatMap((key) => [shipFacts(key, t), shipArchive(key, t)]),
      trainingEffects(1, t),
    ];
    expect(JSON.stringify(others)).not.toMatch(/(techtree|nexusdb|missions)\./);
  }
});
