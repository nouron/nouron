// GET /colony and GET /colony/buildings/available: what the colony screen reads (ColonyController).
import { buildingById, buildings as allBuildings, config } from '../data.ts';
import { apAvailable, capBonus } from '../rules/ap.ts';
import {
  buildingConfig,
  freeSupply,
  levelOf,
  levelupAp,
  levelupRegolith,
  placementCost,
  repairStep,
  reservesFirstLevel,
  workingLevel,
} from '../rules/economy.ts';
import type { Building } from '../rules/economy.ts';
import { FIND_MISSION, findGoods, findLeft, findTotal, isFind, nextLoad } from '../rules/findFlight.ts';
import { returnTick } from '../rules/hangar.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB, UPLINK_STATION } from '../rules/ids.ts';
import { nextExploreFree, repairAp } from '../rules/actions.ts';
import { curveYield, dailySpent, discountedBuildingAp, knowledgeLevel } from '../rules/knowledge.ts';
import { colonyZone } from '../rules/map.ts';
import { phaseProgress } from '../rules/solReport.ts';
import { staffingShare } from '../rules/tick.ts';
import type { GameState, Tile } from '../state.ts';
import { buildingEffects } from './gains.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Routes } from './index.ts';
import { nameOf } from './lobby.ts';
import { harvesterFlow, hintView } from './shell.ts';

const AGRARDOME = 41;
const PATHS = new Set([SCIENCELAB, HANGAR, BAR]);

const label = (name: string, t: Translate) => t(`techtree.${name}`);
const description = (name: string, t: Translate) => t(`buildings.${name.replace(/^building_/, '')}_desc`);

export function imageSlug(name: string): string {
  const key = name.replace(/^building_/, '');
  return key === 'bar' ? 'cantina' : key.replace(/([A-Z])/g, '-$1').toLowerCase();
}

export function tierLabel(buildingId: number, level: number, t: Translate): string | null {
  const entry = Object.entries<{ id: number; tiers?: readonly number[] }>(config.buildings).find(
    ([, b]) => b.id === buildingId,
  );
  if (!entry?.[1].tiers?.includes(level)) return null;
  return t(`techtree.tier_${entry[0]}_${String(level)}`);
}

const apCap = (state: GameState) => config.game.build.ap_cap_per_sol.base + capBonus(state, 'engineer');

/** Colonists a building binds. */
export const workplacesOf = (b: Building) =>
  (reservesFirstLevel(b) ? 1 : b.level) * buildingById(b.buildingId).supplyCost;

/** One building as the colony screen knows it; the action endpoints answer with the same row. */
export function buildingRow(state: GameState, b: Building, t: Translate) {
  const data = buildingById(b.buildingId);
  const cap = apCap(state);
  const spent = b.apCapTick === state.tick ? b.apCapSpent : 0;
  const repair = repairStep(b);
  return {
    building_id: b.buildingId,
    instance_id: b.instanceId,
    level: b.level,
    status_points: b.statusPoints,
    ap_spend: b.apSpent,
    tile_x: b.tileX,
    tile_y: b.tileY,
    pending_until_tick: b.pendingUntilTick,
    building_key: data.name,
    max_level: data.maxLevel,
    supply_cost: data.supplyCost,
    ap_for_levelup: discountedBuildingAp(state, levelupAp(b.buildingId, b.level + 1)),
    max_status_points: data.maxStatusPoints,
    required_building_id: data.requiredBuildingId,
    required_building_level: data.requiredBuildingLevel,
    label: label(data.name, t),
    image_slug: imageSlug(data.name),
    description: description(data.name, t),
    ...buildingEffects(b.buildingId, b.level, t),
    required_list: data.requiredBuildingId
      ? [
          t('colony.level_requirement', {
            name: label(buildingById(data.requiredBuildingId).name, t),
            level: data.requiredBuildingLevel || 1,
          }),
        ]
      : [],
    workplaces: workplacesOf(b),
    in_transit: b.pendingUntilTick !== null && b.pendingUntilTick >= state.tick,
    levelup_cost: reservesFirstLevel(b) ? 0 : levelupRegolith(b.buildingId, b.level + 1),
    first_level_prepaid: reservesFirstLevel(b),
    repair_cost: repair.regolith,
    repair_sp: Math.ceil(repair.sp),
    tier_label: tierLabel(b.buildingId, b.level, t),
    ap_cap: { cap, spent, remaining: Math.max(0, cap - spent) },
  };
}

const REQUIRED_LEVEL: Partial<Record<number, number>> = { 85: 1, 47: 2, 37: 3 };
const requiredLevel = (shipId: number) => REQUIRED_LEVEL[shipId] ?? 1;

const shipEntry = (shipId: number) => {
  const entry = Object.entries(config.ships).find(([, s]) => s.id === shipId);
  if (!entry) throw new Error(`unknown ship ${String(shipId)}`);
  return { key: entry[0], rules: entry[1] };
};

interface FindOffer {
  reason: string;
  costs: { ap_cost: number; organika: number };
  yield: { total: number };
}
type FindAction =
  | { action: 'none'; reason: string; return_sol?: number }
  | ({ action: 'flight'; bay: number; ship_key: string } & FindOffer)
  | ({ action: 'self_salvage' } & FindOffer);

/** The one way to this find the colony offers right now: the freighter for all of it, else the drone, else by hand. */
export function findAction(state: GameState, tile: Tile, type: string): FindAction {
  if (!isFind(type)) return { action: 'none', reason: 'false' };
  const flight = state.missions.find(
    (m) => m.state === 'active' && m.key === FIND_MISSION && m.target?.q === tile.q && m.target.r === tile.r,
  );
  if (flight) return { action: 'none', reason: 'in_flight', return_sol: returnTick(flight) + 1 };

  const { flight: price, types, organika } = config.game.finds;
  const load = nextLoad(tile, type);
  const level = workingLevel(state, HANGAR);
  const ready = state.ships
    .map((s) => ({ ...s, bay: s.bay ?? 0, inBay: s.bay !== null, ...shipEntry(s.shipId) }))
    .filter(
      (s) =>
        s.inBay &&
        s.state === 'docked' &&
        s.rules.find_salvage !== null &&
        level >= Math.max(requiredLevel(s.shipId), s.bay, 1) &&
        s.statusPoints > s.rules.wear_per_sol,
    )
    .sort((a, b) => a.bay - b.bay);
  const left = findLeft(tile, type);
  const freighter = ready.find((s) => s.rules.find_salvage === 'all');
  const drone = ready.find((s) => s.rules.find_salvage === 'load');
  // The last load is home sooner with the drone.
  const ship = left > load ? (freighter ?? drone) : (drone ?? freighter);
  if (ship) {
    return {
      action: 'flight',
      reason: ship === freighter ? 'freighter' : 'drone',
      bay: ship.bay,
      ship_key: ship.key,
      costs: { ap_cost: price.ap_cost, organika },
      yield: { total: ship === freighter ? left : load },
    };
  }
  return {
    action: 'self_salvage',
    reason: level < 1 ? 'self' : 'self_no_ship',
    costs: { ap_cost: types[type].ap, organika },
    yield: { total: load },
  };
}

function findView(state: GameState, tile: Tile, t: Translate) {
  const type = tile.eventType;
  if (!tile.isDeepScanned || !type?.startsWith('find_')) return null;
  const res = isFind(type) && findGoods(type) === 'compounds' ? 'CO' : 'RG';
  const action = findAction(state, tile, type);
  const text = t(`colony.find_reason_${action.reason}`, {
    sol: ('return_sol' in action && action.return_sol) || '',
    load: 'yield' in action ? action.yield.total : '',
    res,
  });
  return {
    type,
    res,
    left: isFind(type) ? findLeft(tile, type) : 0,
    total: isFind(type) ? findTotal(type) : 0,
    false: type === 'find_false',
    action: { ...action, text },
  };
}

/** One tile as the action endpoints answer it. */
export function tileView(state: GameState, tile: Tile, t: Translate) {
  return {
    q: tile.q,
    r: tile.r,
    ring: tile.ring,
    tile_type: tile.tileType,
    event_type: tile.isDeepScanned ? tile.eventType : null,
    is_colony_zone: tile.isColonyZone ? 1 : 0,
    is_explored: tile.isExplored,
    is_deep_scanned: tile.isDeepScanned,
    resource_amount: tile.resourceAmount,
    resource_max: tile.resourceMax,
    has_signal: tile.eventType !== null && tile.isExplored && !tile.isDeepScanned,
    find: findView(state, tile, t),
  };
}

export function tileViews(state: GameState, t: Translate, withDeposits = true) {
  const ccLevel = levelOf(state, COMMAND_CENTER);
  const now = colonyZone(state.tiles, ccLevel);
  const next = colonyZone(state.tiles, ccLevel + 1);
  const limits: Partial<Record<string, number>> = config.game.harvester.resource_max;
  const fresh: Partial<Record<string, number>> = config.game.harvester.fresh_yield;
  const bonus = curveYield(config.game.geology_harvester_bonus_per_level, knowledgeLevel(state, 'geology'));

  return [...state.tiles]
    .sort((a, b) => a.ring - b.ring || a.q - b.q || a.r - b.r)
    .map((tile) => {
      const key = `${String(tile.q)},${String(tile.r)}`;
      const view = {
        ...tileView(state, tile, t),
        next_zone: next.has(key) && !now.has(key) && !(tile.isExplored && tile.tileType === 'terrain_hazard'),
      };
      const max = limits[tile.tileType] ?? 0;
      const worked = state.buildings.some(
        (b) =>
          b.buildingId === HARVESTER &&
          b.level > 0 &&
          b.tileX === tile.q &&
          b.tileY === tile.r &&
          (b.pendingUntilTick ?? -1) < state.tick,
      );
      if (!withDeposits || !worked || max <= 0) return view;
      const left = Math.min(tile.resourceAmount ?? max, max);
      const base = fresh[tile.tileType] ?? 0;
      const rate = left > 0 && base > 0 ? base + bonus : 0;
      return {
        ...view,
        regolith_remaining: left,
        regolith_max: max,
        regolith_per_sol: harvesterFlow(state, staffingShare(state)).net,
        sols_remaining: rate > 0 ? Math.ceil(left / rate) : null,
      };
    });
}

function colonyData({ session, t }: Ctx) {
  const run = session.run;
  if (!run) return { status: 404, body: { message: 'Not Found' } };
  const { state } = run;
  const tiles = tileViews(state, t);
  const freeScan =
    workingLevel(state, UPLINK_STATION) >= config.game.finds.free_scan_uplink_level &&
    dailySpent(state, 'free_scan') === 0;

  return {
    body: {
      tiles,
      colony: { id: 1, name: nameOf(run, t) },
      ccLevel: levelOf(state, COMMAND_CENTER),
      buildingCcLevelOffset: config.game.building_cc_level_offset,
      ccGateTemplate: t('colony.error_building_cc_gate', { level: ':level' }),
      ccBuildingId: COMMAND_CENTER,
      buildings: [...state.buildings]
        .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
        .map((b) => buildingRow(state, b, t)),
      buildingCatalog: Object.fromEntries(
        Object.keys(config.buildings).map((key) => [`building_${key}`, { label: t(`techtree.building_${key}`) }]),
      ),
      apAvailable: apAvailable(state),
      regolith: state.resources.regolith,
      werkstoffe: state.resources.compounds,
      organika: state.resources.organics,
      freeSupply: freeSupply(state),
      currentSol: Math.min(config.game.run.tick_limit, Math.max(1, state.tick + 1)),
      solLimit: config.game.run.tick_limit,
      activeHint: hintView(state, session.profile, t),
      merchantVisit: null,
      merchantItems: [],
      exploreCostPerRing: config.game.colony.explore_cost_per_ring,
      exploreCostDefault: config.game.colony.explore_cost_default,
      tileYields: config.game.harvester.fresh_yield,
      repairDisplayThreshold: config.game.repair.display_threshold,
      damagedThresholdPct: config.game.encounter.damaged_threshold_pct,
      criticalThresholdPct: config.game.encounter.critical_threshold_pct,
      deepScanAp: freeScan ? 0 : config.game.finds.scan_ap,
      freeExploreToday: nextExploreFree(state),
      repairAp: repairAp(state),
      relocateApPerHex: config.game.harvester.relocate_ap_per_hex,
      phaseProgress: phaseProgress(state, t),
      // The one-time card: latched by the rules, shown only while it is still true.
      supplyCapFull:
        state.supplyCapFull &&
        freeSupply(state) <= 0 &&
        session.profile.hintsEnabled &&
        !session.profile.dismissed.includes('visit_supply_full'),
      findTotal: Object.values(config.game.finds.start_pool).reduce((sum, n) => sum + n, 0),
    },
  };
}

function available({ session, t }: Ctx) {
  const run = session.run;
  if (!run) return { status: 404, body: { message: 'Not Found' } };
  const { state } = run;
  const cc = levelOf(state, COMMAND_CENTER);
  const placed = state.buildings.filter((b) => b.tileX !== null);
  const agrardome = placed.some((b) => b.buildingId === AGRARDOME);
  const gate =
    placed.filter((b) => PATHS.has(b.buildingId)).length + 1 + config.game.path_building_gate.cc_level_offset;

  const reason = (id: number): string | null => {
    const data = buildingById(id);
    const neededCc = data.requiredBuildingId === COMMAND_CENTER ? (data.requiredBuildingLevel ?? 0) : 0;
    if (cc < neededCc) return t('colony.build_locked_cc', { level: neededCc });
    if (!PATHS.has(id)) return null;
    if (!agrardome) return t('colony.error_agrardom_required');
    return cc < gate ? t('colony.path_building_locked', { level: gate }) : null;
  };

  return {
    body: {
      buildings: allBuildings
        .filter((b) => b.id !== COMMAND_CENTER && b.id !== HARVESTER)
        .filter((b) => {
          const count = placed.filter((row) => row.buildingId === b.id).length;
          return b.isInstanced ? count < (b.maxInstances ?? Infinity) : count === 0;
        })
        .map((b) => {
          const why = reason(b.id);
          const cost = placementCost(b.id);
          return {
            locked: why !== null,
            locked_reason: why,
            building_id: b.id,
            key: b.name,
            label: label(b.name, t),
            description: description(b.name, t),
            ap_for_levelup: discountedBuildingAp(state, b.apForLevelup),
            max_level: b.maxLevel,
            max_status_points: b.maxStatusPoints,
            is_instanced: b.isInstanced,
            is_path: PATHS.has(b.id),
            supply_cost: b.supplyCost,
            colonists_gain: b.id === HOUSING ? config.buildings.housingComplex.supply_cap : 0,
            build_cost: buildingConfig(b.id)?.build_cost ?? {},
            first_level_regolith: levelupRegolith(b.id, 1),
            placement_cost: Object.fromEntries(
              Object.entries({ 3: cost.regolith, 4: cost.compounds }).filter(([, amount]) => amount > 0),
            ),
          };
        }),
    },
  };
}

export const colonyRoutes: Routes = {
  'GET /colony': colonyData,
  'GET /colony/buildings/available': available,
};
