// The techtree screen (TechtreeController, TechtreeGraph, KnowledgeEffectDescriptionService).
import { buildingById, config, reference } from '../data.ts';
import { act } from '../rules/actions.ts';
import { apAvailable, capBonus } from '../rules/ap.ts';
import { COMMAND_CENTER, HANGAR, HARVESTER, SCIENCELAB } from '../rules/ids.ts';
import { knowledgeProgress } from '../rules/knowledge.ts';
import type { GameState } from '../state.ts';
import { imageSlug, tierLabel, unlocksAt, workplacesOf } from './colony.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';

type Type = 'building' | 'research' | 'ship' | 'personell';
interface Row {
  id: number;
  name: string;
  is_active: number;
  phase: number;
  row: number;
  column: number;
  required_building_id: number | null;
  required_building_level: number | null;
  required_building2_id?: number | null;
  required_building2_level?: number | null;
  ap_for_levelup?: number;
  max_level?: number | null;
  is_instanced?: number;
}

const TYPES: [Type, readonly Row[]][] = [
  ['building', reference.buildings],
  ['research', reference.researches],
  ['ship', reference.ships],
  ['personell', reference.personell],
];
const active = TYPES.map(([type, rows]) => [type, rows.filter((r) => r.is_active === 1)] as const);
const activeBuildings = new Map(active[0]?.[1].map((r) => [r.id, r]));

const requirements = (row: Row) =>
  [
    { id: row.required_building_id ?? 0, level: row.required_building_level ?? 1, dashed: false },
    { id: row.required_building2_id ?? 0, level: row.required_building2_level ?? 1, dashed: true },
  ].filter((r) => r.id > 0);

function ccLevelFor(row: Row, seen: Set<number>): number | null {
  let level: number | null = null;
  for (const req of requirements(row)) {
    let candidate: number | null = null;
    if (req.id === COMMAND_CENTER) candidate = req.level;
    else {
      const via = activeBuildings.get(req.id);
      if (via && !seen.has(req.id)) candidate = ccLevelFor(via, new Set([...seen, req.id]));
    }
    if (candidate !== null) level = Math.max(level ?? 0, candidate);
  }
  return level;
}

/** Where every node sits on the canvas. It depends on the definitions only. */
const nodes = (() => {
  const placed = active.flatMap(([type, rows]) =>
    rows
      .filter((row) => row.phase >= 1 || (type === 'building' && (row.id === COMMAND_CENTER || row.id === HARVESTER)))
      .map((row) => ({
        type,
        row,
        key: `${type}-${String(row.id)}`,
        band: type === 'building' && row.id === COMMAND_CENTER ? 0 : row.phase,
      })),
  );
  const bands = [...new Set(placed.map((n) => n.band))].sort((a, b) => a - b);
  const offset = new Map<number, { start: number; min: number }>();
  let acc = 0;
  for (const band of bands) {
    const rows = placed.filter((n) => n.band === band).map((n) => n.row.row);
    offset.set(band, { start: acc, min: Math.min(...rows) });
    acc += Math.max(...rows) - Math.min(...rows) + 1;
  }
  return placed.map((n) => {
    const at = offset.get(n.band) ?? { start: 0, min: 0 };
    return {
      ...n,
      gridRow: at.start + n.row.row - at.min,
      gridCol: n.row.column - 1,
      ccLevel: n.type === 'building' && n.row.id === COMMAND_CENTER ? null : ccLevelFor(n.row, new Set()),
    };
  });
})();
const nodeKeys = new Set(nodes.map((n) => n.key));

function edges(state: GameState) {
  return nodes
    .filter((n) => n.key !== `building-${String(COMMAND_CENTER)}`)
    .flatMap((n) =>
      requirements(n.row)
        .filter((req) => nodeKeys.has(`building-${String(req.id)}`))
        .filter((req) => req.id !== COMMAND_CENTER || n.band === 1)
        .map((req) => ({
          from: `building-${String(req.id)}`,
          to: n.key,
          dashed: req.dashed,
          level: req.level,
          met: highest(state, req.id) >= req.level,
        })),
    );
}

const highest = (state: GameState, id: number): number =>
  Math.max(0, ...state.buildings.filter((b) => b.buildingId === id).map((b) => b.level));

type Curve = number | { from_level: number; ap?: number } | Record<string, number>;
interface Effect {
  curve: Curve;
  label: string;
  unit: string;
  sign: '+' | '-';
  chip?: { abbr: string; cls: string };
}
const k = config.knowledge;
const g = config.game;
const EFFECTS: Partial<Record<string, Effect[]>> = {
  construction: [{ curve: k.construction.ap_cost_reduction_per_lv, label: 'large_builds', unit: 'AP', sign: '-' }],
  cartography: [
    { curve: k.cartography.mission_ap_reduction, label: 'long_missions', unit: 'AP', sign: '-' },
    { curve: k.cartography.free_explore_from_level, label: 'free_explore', unit: '', sign: '+' },
  ],
  geology: [
    {
      curve: g.geology_harvester_bonus_per_level,
      label: 'harvester_yield',
      unit: 'Rg/Sol',
      sign: '+',
      chip: { abbr: 'RG', cls: 'Rg' },
    },
    { curve: g.geology_instability_risk_reduction_per_lv, label: 'instability_risk', unit: '%', sign: '-' },
  ],
  agronomy: [
    {
      curve: g.agronomy_agrardom_bonus_per_level,
      label: 'agrardom_yield',
      unit: 'Or/Sol',
      sign: '+',
      chip: { abbr: 'OR', cls: 'Or' },
    },
  ],
  health: [{ curve: g.health_plague_risk_reduction_per_lv, label: 'plague_risk', unit: '%', sign: '-' }],
  trade: [
    { curve: k.trade.bar_offer_boost_per_lv, label: 'bar_slot', unit: '', sign: '+' },
    { curve: k.trade.trade_price_bonus_per_lv, label: 'trade_price', unit: '%', sign: '+' },
    { curve: k.trade.negotiate_chance_bonus_per_lv, label: 'negotiate', unit: '%', sign: '+' },
  ],
  defense: [{ curve: g.defense_storm_risk_reduction_per_lv, label: 'storm_risk', unit: '%', sign: '-' }],
};

function valueAt(curve: Curve, level: number): number {
  if (typeof curve === 'number') return curve === level ? 1 : 0;
  if ('from_level' in curve) return curve.from_level === level ? ((curve as { ap?: number }).ap ?? 0) : 0;
  return (curve as Partial<Record<string, number>>)[String(level)] ?? 0;
}

export function effectsAt(key: string, level: number, t: Translate) {
  if (level < 1) return [];
  return (EFFECTS[key] ?? []).flatMap(
    (effect): { text: string; chip: { abbr: string; cls: string; value: string } | null }[] => {
      const delta = valueAt(effect.curve, level);
      if (delta === 0) return [];
      const amount = `${effect.sign}${String(delta)}`;
      const label = t(`techtree.effect_${effect.label}`);
      if (effect.chip) return [{ text: label, chip: { ...effect.chip, value: `${amount}/Sol` } }];
      if (effect.unit === '%') return [{ text: `${amount}% ${label}`, chip: null }];
      return [{ text: [amount, effect.unit, label].filter(Boolean).join(' '), chip: null }];
    },
  );
}

const sciencelabBuilt = (state: GameState): boolean =>
  state.buildings.some((b) => b.buildingId === SCIENCELAB && b.level > 0);

export function roughProgress(apSpent: number, threshold: number): number | null {
  if (apSpent <= 0 || threshold <= 0) return null;
  const bands: readonly number[] = config.game.knowledge_rough_progress_bands;
  const index = bands.findIndex((upper) => apSpent / threshold < upper);
  return (index < 0 ? bands.length : index) + 1;
}

function preview(apSpent: number, threshold: number, capLeft: number, t: Translate) {
  const rough = roughProgress(apSpent, threshold);
  return {
    cap_reached: capLeft < 1,
    rough_progress: rough,
    rough_progress_label: rough === null ? null : t(`knowledge.rough_progress_${String(rough)}`),
    bonus_progress: apSpent > 0,
    ap_spend: 0,
    ap_for_levelup: 0,
    ap_cap: null,
  };
}

function instances(state: GameState, id: number) {
  const cap = config.game.build.ap_cap_per_sol.base + capBonus(state, 'engineer');
  const data = buildingById(id);
  return state.buildings
    .filter((b) => b.buildingId === id && (b.tileX !== null || id === COMMAND_CENTER))
    .sort((a, b) => a.instanceId - b.instanceId)
    .map((b) => {
      const spent = b.apCapTick === state.tick ? b.apCapSpent : 0;
      return {
        instance_id: b.instanceId,
        level: b.level,
        max_level: data.maxLevel,
        status_points: Math.trunc(b.statusPoints),
        max_status_points: data.maxStatusPoints,
        q: b.tileX,
        r: b.tileY,
        ap_cap: { cap, spent, remaining: Math.max(0, cap - spent) },
      };
    });
}

function item(state: GameState, node: (typeof nodes)[number], t: Translate) {
  const { type, row } = node;
  const id = row.id;
  const building = type === 'building' ? buildingById(id) : null;
  const research = type === 'research' ? knowledgeProgress(state, id) : null;
  const own = state.buildings
    .filter((b) => b.buildingId === id)
    .reduce<GameState['buildings'][number] | null>(
      (best, b) => (best === null || b.level >= best.level ? b : best),
      null,
    );
  const level = building ? (own?.level ?? 0) : (research?.level ?? 0);
  const reqs = requirements(row).flatMap((req) => {
    const via = activeBuildings.get(req.id);
    return via
      ? [{ ...req, text: t('colony.level_requirement', { name: t(`techtree.${via.name}`), level: req.level }) }]
      : [];
  });
  const primary = reqs.find((r) => !r.dashed);
  const listed = primary ? reqs.map((r) => r.text) : [];
  const met = requirements(row).every((req) => highest(state, req.id) >= req.level);
  const status = level > 0 ? 'built' : met ? 'available' : 'locked';
  const advisorKey = type === 'personell' ? row.name.replace('techs_', '') : null;
  const advisors: Partial<Record<string, { credits: number }>> = config.advisors;
  const knowledgeKey = row.name.replace(/^knowledge_/, '');
  const effects = (at: number) => (building ? unlocksAt(id, at, t) : research ? effectsAt(knowledgeKey, at, t) : []);
  const maxLevel = research ? research.maxLevel || null : building ? building.maxLevel : (row.max_level ?? null);
  const configured: Partial<Record<number, number>> = Object.fromEntries(
    Object.values<{ id: number; max_instances?: number | null }>(config.buildings).flatMap((b) =>
      b.max_instances == null ? [] : [[b.id, b.max_instances]],
    ),
  );
  const rows = state.buildings.filter((b) => b.buildingId === id).length;

  const base = {
    id,
    type,
    name: t(`techtree.${row.name}`),
    level,
    row: row.row,
    col: row.column,
    grid_row: node.gridRow,
    grid_col: node.gridCol,
    req_cc: node.ccLevel,
    status,
    required_desc: primary ? t('techtree.requires_list', { list: listed.join(' + ') }) : null,
    required_list: listed,
    description:
      type === 'personell'
        ? t(`advisors.${advisorKey ?? ''}_desc`)
        : t(`${DESC_AREA[type]}.${row.name.replace(/^(building|knowledge|ship)_/, '')}_desc`),
    unlocks_next_level: effects(level + 1),
    effects_current_level: effects(level),
    max_level: maxLevel,
    key: row.name,
    image_slug: building ? imageSlug(row.name) : null,
    hire_cost: advisorKey ? (advisors[advisorKey]?.credits ?? null) : null,
    is_instanced: row.is_instanced === 1,
    is_path: building !== null && [SCIENCELAB, HANGAR, 52].includes(id),
    instance_count: building ? rows : 0,
    max_instances: building ? (configured[id] ?? null) : null,
    instances: building ? instances(state, id) : [],
    tier_label: building ? tierLabel(id, level, t) : null,
    workplaces: building && own ? workplacesOf(own) : 0,
    menu_buildable: building !== null && id !== COMMAND_CENTER && id !== HARVESTER,
    acquire_hint: id === HARVESTER && building ? t('techtree.detail_harvester_acquire_hint') : null,
    hangar_cap:
      type === 'ship'
        ? state.buildings.some((b) => b.buildingId === HANGAR)
          ? Math.max(1, highest(state, HANGAR))
          : 0
        : null,
    ap_spend: building ? (own?.apSpent ?? 0) : (research?.apSpent ?? 0),
    ap_for_levelup: research ? research.apForLevelup : (row.ap_for_levelup ?? 0),
    ap_available: building || research ? apAvailable(state) : 0,
    ap_cap: research ? research.apCap : null,
  };
  if (!research) return base;

  const full = {
    ...base,
    rough_progress: null,
    rough_progress_label: null,
    bonus_progress: false,
    investable: status !== 'locked' && (maxLevel === null || level < maxLevel),
  };
  if (sciencelabBuilt(state)) return full;
  return {
    ...full,
    ...preview(research.apSpent, research.apForLevelup, research.apCap.remaining, t),
    unlocks_next_level: [],
    max_level: null,
    lock_reason: status === 'locked' ? 'building' : null,
  };
}

function phases(state: GameState, t: Translate) {
  return [0, 1, 2, 3, 4, 5].map((band) => ({
    cc_level: band,
    items: nodes
      .filter((n) => n.band === band)
      .map((n) => item(state, n, t))
      .sort((a, b) => a.row - b.row || a.col - b.col),
  }));
}

function techState(state: GameState, id: number, t: Translate) {
  const node = nodes.find((n) => n.type === 'research' && n.row.id === id);
  if (!node) return null;
  const p = knowledgeProgress(state, id);
  const base = {
    id,
    level: p.level,
    ap_spend: p.apSpent,
    ap_for_levelup: p.apForLevelup,
    ap_cap: p.apCap,
    status: item(state, node, t).status,
  };
  return sciencelabBuilt(state) ? base : { ...base, ...preview(p.apSpent, p.apForLevelup, p.apCap.remaining, t) };
}

const notFound: Res = { status: 404, body: { message: 'Not Found' } };

function order({ session, t, params, body }: Ctx): Res {
  const run = session.run;
  if (run?.state.run.status !== 'active') return notFound;
  const id = Number(params.id);
  const { order: kind, ap } = (body ?? {}) as { order?: unknown; ap?: unknown };
  const name = typeof kind === 'string' ? kind : '';
  const refuse = (error: string): Res => ({
    status: 422,
    body: {
      success: false,
      order: name,
      error,
      message: t(
        `techtree.error_${error}`,
        error === 'knowledge_ap_cap' ? { cap: knowledgeProgress(run.state, id).apCap.cap } : {},
      ),
    },
  });
  if (name !== 'add' && name !== 'levelup') return refuse('unknown_order');
  const outcome = act(run.state, { type: 'research', id, order: name, ap: Number(ap ?? 1) });
  if (!outcome.ok) return refuse(outcome.error);
  run.state = outcome.state;
  const blocked = outcome.info.blocked ?? null;
  return {
    body: {
      success: true,
      order: name,
      leveled_up: name === 'add' && (outcome.info.leveledUp ?? false),
      levelup_blocked_reason: blocked,
      levelup_blocked_message: blocked ? t(`techtree.error_${blocked}`) : null,
      tech: techState(run.state, id, t),
      ap_available: apAvailable(run.state),
      phases_update: {
        phases: phases(run.state, t).map((p) => ({
          items: p.items.map((x) => ({ id: x.id, type: x.type, status: x.status })),
        })),
        edges: edges(run.state),
      },
    },
  };
}

/** Where a card's factual text lives; the narrative text (`techtree.desc_techs_*`) belongs to the data archive. */
const DESC_AREA = { building: 'buildings', research: 'knowledge', ship: 'ships' } as const;

export const techtreeRoutes: Routes = {
  'GET /techtree': ({ session, t }) => {
    if (!session.run) return notFound;
    const { state } = session.run;
    const locked = !sciencelabBuilt(state);
    const { profile } = session;
    return {
      body: {
        phases: phases(state, t),
        edges: edges(state),
        preview: locked,
        first_visit: !locked && profile.hintsEnabled && !profile.dismissed.includes('visit_techtree'),
      },
    };
  },
  'POST /techtree/research/:id/order': order,
};
