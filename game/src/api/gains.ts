// What buildings, knowledge, advisors, ships and trainings give: one source for every card and for the data archive.
import { buildingById, buildings as allBuildings, config, reference } from '../data.ts';
import { MAX_BAY } from '../rules/hangar.ts';
import { BAR, COMMAND_CENTER, HANGAR, SCIENCELAB, UPLINK_STATION } from '../rules/ids.ts';
import { curveYield, type KnowledgeKey } from '../rules/knowledge.ts';
import { TRADING_POST_TIER } from '../rules/trade.ts';
import { trainingCap } from '../rules/training.ts';
import type { Translate } from './i18n.ts';

const AGRARDOME = 41;
const PATHS = new Set([SCIENCELAB, HANGAR, BAR]);

function unlocksAt(buildingId: number, level: number, t: Translate) {
  const names: string[] = [];
  for (const table of [reference.buildings, reference.ships, reference.personell]) {
    for (const row of table) {
      if (row.is_active === 1 && row.required_building_id === buildingId && row.required_building_level === level) {
        names.push(row.name);
      }
    }
  }
  for (const row of reference.researches) {
    if (row.is_active !== 1) continue;
    const first = row.required_building_id === buildingId && row.required_building_level === level;
    const extra = row as { required_building2_id: number | null; required_building2_level: number | null };
    const second = extra.required_building2_id === buildingId && extra.required_building2_level === level;
    if (first || second) names.push(row.name);
  }
  return names.map((name) => t(`techtree.${name}`));
}

/** One effect: its total now, in brackets on the card what the next level adds. */
interface EffectRow {
  label: string;
  /** Resource class for the icon. */
  cls: string | null;
  now: string;
  gain: string;
}
interface Gain<Value = unknown> {
  /** What the building gives in total at a level; `value` is the config field the gain belongs to. */
  total: (level: number, value: Value, buildingId: number) => number;
  /** Text keys: `techtree.gain_*` in few words for the card, `nexusdb.gain_*` in full for the data archive. */
  text: string;
  cls?: string;
  percent?: boolean;
  /** Something a level opens, not an amount: listed with the unlocks. */
  unlock?: boolean;
  /** Only on the card or only in the archive, when the card sums up what the archive lists one by one. */
  only?: 'card' | 'archive';
  /** The card says only whether it still grows. */
  inWords?: boolean;
  /** There already without the first level (a cap the advisor raises). */
  baseline?: boolean;
  /** A figure that levels only change (delivery time): the first level brings no plus. */
  figure?: boolean;
}
const from = (tier: number, value: number) => (level: number) => (level >= tier ? value : 0);
const percent = (share: number) => Math.round(share * 100);
const advantage = (tier: number) => (level: number, bonus: number) => from(tier, percent(bonus))(level);

type BuildingConfig = (typeof config.buildings)[keyof typeof config.buildings];
type FieldOf<B> = B extends B ? keyof B : never;
type ValueOf<B, F extends PropertyKey> =
  B extends Partial<Record<F, infer V>> ? (F extends keyof B ? V : never) : never;
type FieldGains<B> = { [F in FieldOf<B>]: Gain<ValueOf<B, F>>[] };

/**
 * Every field of data/config/buildings.ts, in the order of display: what it gives, or [] if it is no bonus. A building
 * that gets one of these fields shows its bonus by itself; a new field does not compile until it has its line here.
 */
const FIELD_GAINS: FieldGains<BuildingConfig> = {
  // The command center brings its colonists once, housing with every level.
  supply_cap: [
    {
      total: (level, cap, id) => (id === COMMAND_CENTER ? Math.min(level, 1) : level) * cap,
      text: 'colonists',
      cls: 'Sup',
    },
  ],
  trust_per_lv: [{ total: (level, trust) => level * trust, text: 'trust' }],
  // The lab makes knowledge cheaper, hence negative.
  knowledge_ap_cost_reduction_per_lv: [{ total: (level, curve) => -curveYield(curve, level), text: 'knowledge_ap' }],
  plague_risk_reduction_pct_per_level: [
    {
      total: (level, share) => -percent(Math.min(config.buildings.infirmary.plague_risk_reduction_cap, level * share)),
      text: 'illness_risk',
      percent: true,
    },
  ],
  plague_ap_mitigation: [{ total: (level, ap) => -from(1, ap)(level), text: 'illness_ap' }],
  plague_sols_shorter_per_level: [{ total: (level, sols) => -level * sols, text: 'illness_sols' }],
  sp_loss_mitigation_pct: [
    { total: (level, share) => -from(1, percent(share))(level), text: 'storm_damage', percent: true },
  ],
  trust_event_mitigation: [{ total: (level, points) => -from(1, points)(level), text: 'trust_loss' }],
  recycle_pct: [
    {
      total: (level, share) => from(config.buildings.securityHub.recycle_min_level, percent(share))(level),
      text: 'recycling',
      percent: true,
    },
  ],
  merchant_price_bonus: [
    { total: advantage(TRADING_POST_TIER.bar), text: 'trade_bar', percent: true },
    { total: advantage(TRADING_POST_TIER.merchant), text: 'trade_merchant', percent: true },
    { total: advantage(TRADING_POST_TIER.nexus), text: 'trade_nexus', percent: true },
  ],
  id: [],
  build_cost: [],
  supply_cost: [],
  decay_rate: [],
  max_status_points: [],
  max_level: [],
  max_instances: [],
  tiers: [],
  cc_upgrade_regolith_per_level: [],
  cc_upgrade_ap_by_level: [],
  plague_risk_reduction_cap: [],
  recycle_min_level: [],
};

/** The table entry of a level; above the table the last one counts. */
const step = (table: Record<string, number>, level: number) =>
  level < 1 ? 0 : (table[String(Math.min(level, Math.max(...Object.keys(table).map(Number))))] ?? 0);

const { game, path_depth: paths } = config;
const { encounter, concern } = game.bar;
const highestOf = (table: Record<string, number>, level: number) =>
  Math.max(0, ...Object.entries(table).flatMap(([n, required]) => (required <= level ? [Number(n)] : [])));
const perLevel = (table: Record<string, number>) => (level: number) => step(table, level);
const chance = (table: Record<string, number>) => (level: number) => percent(step(table, level));
const archive = (text: string, table: Record<string, number>, cls: string): Gain => ({
  total: perLevel(table),
  text,
  cls,
  only: 'archive',
});
const highestBuilding = Math.max(...allBuildings.filter((b) => b.id !== COMMAND_CENTER).map((b) => b.maxLevel ?? 1));

/** Bonuses whose values stand outside of buildings.ts: a new one there needs its line here. */
const OTHER_GAINS: Partial<Record<number, Gain[]>> = {
  [COMMAND_CENTER]: [
    { total: (level) => Math.min(level, game.advisor.max_slots), text: 'advisor_slots' },
    {
      total: (level) => game.colony_zone_expansion.slice(0, level).reduce((a, b) => a + b, 0),
      text: 'fields',
    },
    {
      total: (level) => (level < 1 ? 0 : Math.min(level + game.building_cc_level_offset, highestBuilding)),
      text: 'building_level',
      figure: true,
    },
    {
      total: (level) => (level < 1 ? 0 : highestOf({ 1: 1, 2: 1, 3: 1, ...game.knowledge_cc_level_cap }, level)),
      text: 'knowledge_level',
      figure: true,
    },
    {
      total: (level) => Math.min(PATHS.size, Math.max(0, level - game.path_building_gate.cc_level_offset)),
      text: 'path_buildings',
    },
    { total: from(game.hangar.nexus_credit_min_cc_level, 1), text: 'nexus_credit', unlock: true },
  ],
  [AGRARDOME]: [{ total: (level) => curveYield(game.production_curve['41']['5'], level), text: 'organics', cls: 'Or' }],
  [HANGAR]: [
    { total: (level) => Math.min(level, MAX_BAY), text: 'bays' },
    { total: trainingCap, text: 'training', figure: true },
    {
      total: (level) => Object.values(paths.family_unlock_hangar_level).filter((required) => level >= required).length,
      text: 'training_kinds',
    },
    // The freighter comes with this level.
    { total: from(2, 1), text: 'find_all', unlock: true },
  ],
  [BAR]: [
    { total: perLevel(game.bar.level_max_concurrent), text: 'bar_offers' },
    { total: perLevel(game.bar.level_offer_duration), text: 'bar_duration', figure: true },
    { total: chance(encounter.spawn_chance_per_level), text: 'bar_encounter', percent: true, figure: true },
    { total: chance(concern.spawn_chance_per_level), text: 'bar_concern', percent: true, figure: true },
    { total: perLevel(encounter.wager.payout_credits_per_level), text: 'bar_stakes', only: 'card', inWords: true },
    archive('wager_stake', encounter.wager.stake_amount_per_level, 'Rg'),
    archive('wager_payout', encounter.wager.payout_credits_per_level, 'Cr'),
    archive('auction_give', encounter.auction.give_amount_per_level, 'Or'),
    archive('auction_payout', encounter.auction.payout_credits_per_level, 'Cr'),
    archive('contract_credits', encounter.contract.credits_per_tick_per_level, 'Cr'),
    archive('doctor_compounds', concern.doctor.compounds_amount_per_level, 'Co'),
    { total: from(paths.conversation_option_cantina_level.long, 1), text: 'long_talks', unlock: true },
  ],
  [UPLINK_STATION]: [
    { total: (level) => level * game.credits.relay_bonus_per_uplink_level, text: 'credits', cls: 'Cr' },
    { total: (level) => level * game.trust.home_channel.trust_per_uplink_level, text: 'home_channel' },
    { total: from(game.finds.free_scan_uplink_level, 1), text: 'free_scan' },
    { total: perLevel(game.economy.delayed_import_delivery_ticks), text: 'import_time', figure: true },
    { total: from(1, 1), text: 'nexus_import', unlock: true },
  ],
};

/** The bonuses a config entry carries in its own fields, ready to ask for a level. */
function own(fields: object, entry: object, id: number): Gain[] {
  const values = entry as Record<string, unknown>;
  return Object.entries(fields as Record<string, Gain[]>).flatMap(([field, gains]) =>
    field in values ? gains.map((g): Gain => ({ ...g, total: (level) => g.total(level, values[field], id) })) : [],
  );
}

const buildingGains = (id: number): Gain[] => [
  ...own(FIELD_GAINS, Object.values<BuildingConfig>(config.buildings).find((b) => b.id === id) ?? {}, id),
  ...(OTHER_GAINS[id] ?? []),
];

const at = (g: Gain, level: number) => g.total(level, undefined, 0);
const signed = (n: number, t: Translate, plus = '') =>
  `${n < 0 ? '−' : plus}${String(Math.abs(n)).replace('.', () => t('techtree.decimal_mark'))}`;
const unit = (g: Gain) => (g.percent ? ' %' : '');
const opened = (gains: Gain[], level: number, t: Translate, area: 'techtree' | 'nexusdb') =>
  gains.filter((g) => g.unlock && at(g, level) > 0 && at(g, level - 1) === 0).map((g) => t(`${area}.gain_${g.text}`));

/**
 * The card: what something gives at this level (totals) and what the next one adds.
 * Plain values of the thing itself: what others add (advisors, knowledge, understaffing) is not counted in.
 */
function rows(gains: Gain[], level: number, last: boolean, t: Translate): EffectRow[] {
  return gains.flatMap((g): EffectRow[] => {
    if (g.unlock || g.only === 'archive' || (g.inWords && level < 1)) return [];
    const now = level < 1 && !g.baseline ? 0 : at(g, level);
    const more = last ? 0 : at(g, level + 1) - now;
    if (now === 0 && more === 0) return [];
    const row = { label: t(`techtree.gain_${g.text}`), cls: g.cls ?? null };
    if (g.inWords) return [{ ...row, now: t(`techtree.value_${more > 0 ? 'rising' : 'highest'}`), gain: '' }];
    return [
      {
        ...row,
        now: now === 0 ? '' : signed(now, t) + unit(g),
        gain: more === 0 ? '' : signed(more, t, now === 0 && g.figure ? '' : '+') + (now === 0 ? unit(g) : ''),
      },
    ];
  });
}

/** The data archive: every effect in full words with its total at every level. */
function table(gains: Gain[], maxLevel: number, t: Translate) {
  const levels = Array.from({ length: maxLevel }, (_, i) => i + 1);
  return gains
    .filter((g) => !g.unlock && g.only !== 'card' && at(g, maxLevel) !== 0)
    .map((g) => ({
      label: t(`nexusdb.gain_${g.text}`),
      values: levels.map((level) => signed(at(g, level), t) + unit(g)),
    }));
}

function card(
  gains: Gain[],
  level: number,
  maxLevel: number | null,
  t: Translate,
  unlocks: (level: number) => string[],
) {
  const last = maxLevel !== null && level >= maxLevel;
  return {
    effects: rows(gains, level, last, t),
    unlocks_now: level < 1 ? [] : [...unlocks(level), ...opened(gains, level, t, 'techtree')],
    unlocks_next: last ? [] : [...unlocks(level + 1), ...opened(gains, level + 1, t, 'techtree')],
  };
}

function archived(gains: Gain[], maxLevel: number, t: Translate, unlocks: (level: number) => string[]) {
  return {
    effects: table(gains, maxLevel, t),
    unlocks: Array.from({ length: maxLevel }, (_, i) => [...unlocks(i + 1), ...opened(gains, i + 1, t, 'nexusdb')]),
  };
}

export const buildingEffects = (id: number, level: number, t: Translate) =>
  card(buildingGains(id), level, buildingById(id).maxLevel, t, (n) => unlocksAt(id, n, t));
export const buildingArchive = (id: number, maxLevel: number, t: Translate) =>
  archived(buildingGains(id), maxLevel, t, (n) => unlocksAt(id, n, t));

// ---------------------------------------------------------------- knowledge

type KnowledgeConfig = (typeof config.knowledge)[KnowledgeKey];
const curve =
  (values: Record<string, number>, sign = 1) =>
  (level: number) =>
    sign * curveYield(values, level);

/** Every field of data/config/knowledge.ts, as for the buildings. */
const KNOWLEDGE_FIELDS: FieldGains<KnowledgeConfig> = {
  trust_per_lv: [{ total: (level, trust) => level * trust, text: 'trust' }],
  ap_cost_reduction_per_lv: [{ total: (level, values) => curve(values, -1)(level), text: 'large_builds' }],
  mission_ap_reduction: [{ total: (level, rule) => -from(rule.from_level, rule.ap)(level), text: 'long_missions' }],
  free_explore_from_level: [{ total: (level, first) => from(first, 1)(level), text: 'free_explore' }],
  bar_offer_boost_per_lv: [{ total: (level, values) => curve(values)(level), text: 'bar_offers' }],
  trade_price_bonus_per_lv: [
    { total: (level, values) => curve(values)(level), text: 'trade_advantage', percent: true },
  ],
  negotiate_chance_bonus_per_lv: [{ total: (level, values) => curve(values)(level), text: 'negotiate', percent: true }],
  id: [],
  decay_rate: [],
  max_status_points: [],
  credits: [],
  levelup_costs: [],
};

/** Knowledge bonuses whose values stand in game.ts: a new one there needs its line here. */
const OTHER_KNOWLEDGE: Partial<Record<KnowledgeKey, Gain[]>> = {
  geology: [{ total: curve(game.geology_harvester_bonus_per_level), text: 'harvester_regolith', cls: 'Rg' }],
  agronomy: [{ total: curve(game.agronomy_agrardom_bonus_per_level), text: 'agrardom_organics', cls: 'Or' }],
  health: [{ total: curve(game.health_plague_risk_reduction_per_lv, -1), text: 'illness_risk', percent: true }],
  defense: [{ total: curve(game.defense_storm_risk_reduction_per_lv, -1), text: 'storm_risk', percent: true }],
};

/** Missions that need this knowledge, with the level that opens them. */
const missionsOf = (key: KnowledgeKey): [string, number][] =>
  Object.entries<{ requires: object }>(config.missions.catalog).flatMap(([mission, { requires }]) => {
    const level = (requires as { knowledge?: Partial<Record<KnowledgeKey, number>> }).knowledge?.[key];
    return level === undefined ? [] : [[mission, level]];
  });

/** Every level above the one a mission needs makes it safer and cheaper. */
function missionGains(key: KnowledgeKey): Gain[] {
  const first = Math.min(...missionsOf(key).map(([, level]) => level));
  if (!Number.isFinite(first)) return [];
  const above = (level: number) => Math.max(0, level - first);
  const {
    organika_per_sol: provisions,
    organika_floor_per_sol: floor,
    organika_scaling_per_level: less,
  } = config.missions;
  return [
    {
      total: (level) => percent(above(level) * game.missions.difficulty.knowledge_bonus_pct_per_level),
      text: 'mission_chance',
      percent: true,
    },
    { total: (level) => -Math.min(provisions - floor, above(level) * less), text: 'mission_organics', cls: 'Or' },
  ];
}

const knowledgeGains = (key: KnowledgeKey): Gain[] => [
  ...own(KNOWLEDGE_FIELDS, config.knowledge[key], 0),
  ...(OTHER_KNOWLEDGE[key] ?? []),
  ...missionGains(key),
];
const highestKnowledge = (key: KnowledgeKey) => Object.keys(config.knowledge[key].levelup_costs).length;
const missionsAt = (key: KnowledgeKey, t: Translate) => (level: number) =>
  missionsOf(key).flatMap(([mission, required]) => (required === level ? [t(`missions.${mission}_name`)] : []));

export const knowledgeEffects = (key: KnowledgeKey, level: number, t: Translate) =>
  card(knowledgeGains(key), level, highestKnowledge(key), t, missionsAt(key, t));
export const knowledgeArchive = (key: KnowledgeKey, t: Translate) =>
  archived(knowledgeGains(key), highestKnowledge(key), t, missionsAt(key, t));

// ---------------------------------------------------------------- advisors, by rank

type AdvisorKey = 'engineer' | 'scientist' | 'pilot' | 'trader';
const HIGHEST_RANK = 3;
const byRank =
  (values: Record<string, number>, base = 0) =>
  (rank: number) =>
    base + (values[String(rank)] ?? 0);
const cap = (base: number, text: string): Gain => ({
  total: byRank(game.advisor.cap_bonus_per_rank, base),
  text,
  baseline: true,
});
const AP: Gain = { total: byRank(game.advisor.ap_per_rank), text: 'ap' };
const ADVISOR_GAINS: Record<AdvisorKey, Gain[]> = {
  engineer: [AP, cap(game.build.ap_cap_per_sol.base, 'cap_building')],
  scientist: [AP, cap(game.knowledge_ap_cap_per_sol.base, 'cap_knowledge')],
  pilot: [
    AP,
    cap(paths.training_ap_cap_per_sol.base, 'cap_training'),
    {
      total: (rank) => percent(rank * game.missions.difficulty.pilot_rank_bonus_pct),
      text: 'mission_chance',
      percent: true,
    },
  ],
  trader: [
    AP,
    { total: byRank(game.hangar.consul_ap_discount), text: 'ship_discount', cls: 'Cr' },
    { total: (rank) => percent(game.bar.trader_discount[rank] ?? 0), text: 'trade_bar', percent: true },
    { total: (rank) => percent(game.bar.negotiate_success_chance[rank] ?? 0), text: 'negotiate', percent: true },
    { total: (rank) => game.bar.guest_count[rank]?.[1] ?? 0, text: 'bar_guests', baseline: true },
    { total: (rank) => game.merchant.forecast_sols[rank] ?? 0, text: 'merchant_forecast' },
    { total: (rank) => game.bar.guest_count[rank]?.[0] ?? 0, text: 'sure_guest', unlock: true },
    { total: from(3, 1), text: 'merchant_compounds', unlock: true },
  ],
};
const nothing = () => [];

export const isAdvisor = (key: string): key is AdvisorKey => key in ADVISOR_GAINS;
export const advisorEffects = (key: AdvisorKey, rank: number, t: Translate) =>
  card(ADVISOR_GAINS[key], rank, HIGHEST_RANK, t, nothing);
export const advisorArchive = (key: AdvisorKey, t: Translate) => archived(ADVISOR_GAINS[key], HIGHEST_RANK, t, nothing);

// ---------------------------------------------------------------- ships and trainings

type ShipKey = keyof typeof config.ships;
const shipGains = (key: ShipKey): Gain[] => {
  const ship = config.ships[key];
  return [
    { total: () => ship.nexus_cost, text: 'ship_price', cls: 'Cr' },
    { total: () => ship.nexus_delivery_ticks, text: 'ship_delivery' },
    { total: () => ship.wear_per_sol, text: 'ship_wear' },
    ...(ship.find_salvage ? [{ total: from(1, 1), text: `find_${ship.find_salvage}`, unlock: true }] : []),
  ];
};
export const isShip = (key: string): key is ShipKey => key in config.ships;
const shipMissions = (key: ShipKey, t: Translate) => () =>
  Object.entries<{ ships: readonly string[] }>(config.missions.catalog).flatMap(([mission, { ships }]) =>
    ships.includes(key) ? [t(`missions.${mission}_name`)] : [],
  );
/** On the card the way a ship salvages is a fact of its own, not one more mission. */
export const shipFacts = (key: ShipKey, t: Translate) => {
  const how = config.ships[key].find_salvage;
  const gains = shipGains(key).filter((gain) => !gain.unlock);
  return { ...card(gains, 1, 1, t, shipMissions(key, t)), salvage: how ? t(`techtree.gain_find_${how}`) : null };
};
export const shipArchive = (key: ShipKey, t: Translate) => archived(shipGains(key), 1, t, shipMissions(key, t));

const TRAINING: Gain[] = [
  { total: (level) => percent(paths.yield_per_level * level), text: 'mission_yield', percent: true },
];
export const trainingEffects = (level: number, t: Translate) => card(TRAINING, level, paths.max_level, t, nothing);
