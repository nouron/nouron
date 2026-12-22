// The data archive (NexusDbController): a catalog built from the definitions and the texts.
import { config, reference } from '../data.ts';
import { levelupAp, levelupRegolith, placementCost } from '../rules/economy.ts';
import { COMMAND_CENTER, HANGAR, SCIENCELAB } from '../rules/ids.ts';
import type { Translate } from './i18n.ts';
import type { Routes } from './index.ts';
import { effectsAt } from './techtree.ts';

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
}

const listed = <T extends Row>(rows: readonly T[]): T[] =>
  rows.filter((r) => r.is_active === 1).sort((a, b) => a.phase - b.phase || a.row - b.row || a.column - b.column);
const label = (id: number, t: Translate): string =>
  t(`techtree.${reference.buildings.find((b) => b.id === id)?.name ?? ''}`);

function requirements(row: Row, t: Translate) {
  const pairs = [
    [row.required_building_id, row.required_building_level],
    [row.required_building2_id, row.required_building2_level],
  ] as const;
  return pairs.flatMap(([id, level]) =>
    id != null && reference.buildings.some((b) => b.id === id) ? [{ label: label(id, t), level: level ?? 1 }] : [],
  );
}

function buildings(t: Translate) {
  return listed<Row & { max_level: number | null; supply_cost: number }>(reference.buildings).map((b) => {
    const maxLevel = b.max_level ?? 1;
    const req = b.required_building_id;
    const reqLevel = b.required_building_level ?? 1;
    const { regolith, compounds } = b.id === 27 ? { regolith: 0, compounds: 0 } : placementCost(b.id);
    const cost = Object.fromEntries(
      [
        [3, regolith],
        [4, compounds],
      ].filter(([, amount]) => (amount ?? 0) > 0),
    ) as Record<number, number>;
    return {
      key: b.name,
      label: t(`techtree.${b.name}`),
      description: t(`techtree.desc_techs_${b.name.replace(/^building_/, '')}`),
      requires: {
        cc_level: req === COMMAND_CENTER ? reqLevel : null,
        building: req != null && req !== COMMAND_CENTER ? { label: label(req, t), level: reqLevel } : null,
      },
      max_level: maxLevel,
      supply_cost: b.supply_cost,
      // PHP writes an empty cost list as an array.
      placement_cost: Object.keys(cost).length > 0 ? cost : [],
      levels: Array.from({ length: maxLevel }, (_, i) => ({
        level: i + 1,
        ap: levelupAp(b.id, i + 1),
        regolith: levelupRegolith(b.id, i + 1),
      })),
      is_path: [SCIENCELAB, HANGAR, 52].includes(b.id),
    };
  });
}

function knowledge(t: Translate) {
  return listed(reference.researches).map((r) => {
    const key = r.name.replace(/^knowledge_/, '');
    const definition = (
      config.knowledge as Partial<Record<string, { trust_per_lv?: number; levelup_costs: Record<string, number> }>>
    )[key];
    const trust = definition?.trust_per_lv ?? 0;
    const levels = Object.entries(definition?.levelup_costs ?? {}).map(([level, ap]) => ({
      level: Number(level),
      ap,
      effects: [
        ...effectsAt(key, Number(level), t).map((line) => line.text + (line.chip ? ` ${line.chip.value}` : '')),
        ...(trust === 0 ? [] : [t('nexusdb.effect_trust', { n: `${trust > 0 ? '+' : ''}${String(trust)}` })]),
      ],
    }));
    return {
      key: r.name,
      label: t(`techtree.${r.name}`),
      description: t(`techtree.desc_techs_${key}`),
      requires: requirements(r, t),
      max_level: levels.length,
      levels,
    };
  });
}

function ships(t: Translate) {
  return listed(reference.ships).map((r) => {
    const key = r.name.replace(/^ship_/, '');
    const ship = (config.ships as Partial<Record<string, { nexus_cost: number; nexus_delivery_ticks: number }>>)[key];
    return {
      key: r.name,
      label: t(`ships.${key}`),
      description: t(`techtree.desc_techs_${key}`),
      requires: requirements(r, t),
      nexus_cost: ship?.nexus_cost ?? 0,
      delivery_sols: ship?.nexus_delivery_ticks ?? 0,
    };
  });
}

const FOCUS: Partial<Record<string, string>> = {
  scientist: 'building_sciencelab',
  pilot: 'building_hangar',
  trader: 'building_bar',
};

function ranks(key: string, hireCost: number, t: Translate) {
  const game = config.game;
  const at = (table: object, rank: string): number => (table as Partial<Record<string, number>>)[rank] ?? 0;
  return Object.entries(game.advisor.upkeep).map(([rank, upkeep]) => {
    const n = (value: number) => ({ n: value });
    const cap = at(game.advisor.cap_bonus_per_rank, rank);
    const bonuses = [t('nexusdb.bonus_ap', n(at(game.advisor.ap_per_rank, rank)))];
    if (key === 'engineer') bonuses.push(t('nexusdb.bonus_ap_cap', n(game.build.ap_cap_per_sol.base + cap)));
    else if (key === 'scientist') {
      bonuses.push(t('nexusdb.bonus_ap_cap_lab', n(game.knowledge_ap_cap_per_sol.base + cap)));
    } else if (key === 'pilot') {
      bonuses.push(
        t('nexusdb.bonus_ap_cap_training', n(config.path_depth.training_ap_cap_per_sol.base + cap)),
        t(
          'nexusdb.bonus_mission_chance',
          n(Math.round(Number(rank) * game.missions.difficulty.pilot_rank_bonus_pct * 100)),
        ),
      );
    } else if (key === 'trader') {
      bonuses.push(
        t('nexusdb.bonus_ship_discount', n(at(game.hangar.consul_ap_discount, rank))),
        t('nexusdb.bonus_merchant_forecast', n(at(game.merchant.forecast_sols, rank))),
      );
    }
    return {
      rank: Number(rank),
      cost: rank === '1' ? hireCost : at(game.advisor.promotion_costs, rank),
      upkeep,
      bonuses,
    };
  });
}

function advisors(t: Translate) {
  return listed(reference.personell)
    .filter((r) => r.name !== 'techs_strategist')
    .map((r) => {
      const key = r.name.replace(/^techs_/, '');
      const hireCost = (config.advisors as Partial<Record<string, { credits: number }>>)[key]?.credits ?? 0;
      return {
        key: r.name,
        label: t(`advisors.${key}`),
        description: t(`advisors.${key}_desc`),
        requires: requirements(r, t),
        hire_cost: hireCost,
        focus_building: FOCUS[key] ?? null,
        ranks: ranks(key, hireCost, t),
      };
    });
}

export const nexusDbRoutes: Routes = {
  'GET /nexus-db': ({ session, t }) => {
    if (!session.run) return { status: 404, body: { message: 'Not Found' } };
    const { profile } = session;
    return {
      body: {
        first_visit: profile.hintsEnabled && !profile.dismissed.includes('visit_nexusdb'),
        buildings: buildings(t),
        knowledge: knowledge(t),
        ships: ships(t),
        advisors: advisors(t),
      },
    };
  },
};
