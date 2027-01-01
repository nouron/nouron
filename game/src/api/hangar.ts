// The hangar screen (HangarController, the views of HangarService) and the training of mission families.
import { config, reference } from '../data.ts';
import { act, type Action } from '../rules/actions.ts';
import { apAvailable, capBonus, isLocked } from '../rules/ap.ts';
import { levelOf, standsBroken } from '../rules/economy.ts';
import { FIND_TYPES, findGoods, findInFlight, findLeft, nextLoad } from '../rules/findFlight.ts';
import { flightSols, missionAp, provisions, returnTick, departureChance, type Difficulty } from '../rules/hangar.ts';
import { COMMAND_CENTER, HANGAR } from '../rules/ids.ts';
import { dailySpent, knowledgeBlocker, type KnowledgeKey, knowledgeLevel } from '../rules/knowledge.ts';
import { yieldFactor } from '../rules/training.ts';
import { nextTrust } from '../rules/tick.ts';
import { favourSolsLeft, nexusDelivery, nexusFavour, nexusPrice } from '../rules/nexusEffects.ts';
import type { GameState } from '../state.ts';
import { tileView } from './colony.ts';
import { isShip, shipFacts, trainingEffects } from './gains.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';
import { openTask } from './commandCenter.ts';

type Ship = GameState['ships'][number];
type Fields = Record<string, unknown>;
interface Reward {
  loot_table?: Reward[];
  [type: string]: unknown;
}
interface Mission {
  ships: string[];
  sol_distance?: number;
  requires: { knowledge?: Partial<Record<KnowledgeKey, number>> } | never[];
  target_type?: string;
  reward: Reward;
  extra_cost?: { organics?: number };
  difficulties: Difficulty[];
  roll?: boolean;
}

const catalog = config.missions.catalog as unknown as Record<string, Mission>;
const FIND = 'mission_find_salvage';
const ORDERABLE = [37, 47, 85];
const REQUIRED_LEVEL: Partial<Record<number, number>> = { 85: 1, 47: 2, 37: 3 };
const requiredLevel = (shipId: number): number => REQUIRED_LEVEL[shipId] ?? 1;
const shipEntry = (shipId: number) => Object.entries(config.ships).find(([, s]) => s.id === shipId);
const shipName = (shipId: number): string => reference.ships.find((s) => s.id === shipId)?.name ?? '';
const maxStatus = (): number => config.game.ship_repair.max_status_points;
const round2 = (n: number): number => Math.round(n * 100) / 100;

function readiness(shipId: number, statusPoints: number, distance: number) {
  const wear = round2((shipEntry(shipId)?.[1].wear_per_sol ?? 1) * flightSols(distance));
  const after = round2(statusPoints - wear);
  const perClick = Math.max(1, config.game.ship_repair.sp_per_click);
  const clicks = after > 0 ? 0 : Math.floor(-after / perClick) + 1;
  return {
    ready: after > 0,
    wear,
    sp_after: after,
    repair_clicks: clicks,
    repair_ap: clicks * config.game.ship_repair.ap_per_click,
  };
}

const distances = [...new Set(Object.values(catalog).map((m) => m.sol_distance ?? 0))];

function hangarRow(state: GameState) {
  return state.buildings.filter((b) => b.buildingId === HANGAR).sort((a, b) => a.instanceId - b.instanceId)[0];
}

const hangarMaxLevel = (state: GameState): number =>
  Math.max(0, ...state.buildings.filter((b) => b.buildingId === HANGAR).map((b) => b.level));

function missionView(state: GameState, ship: Ship, bay: number, t: Translate) {
  const m = state.missions.find((x) => x.state === 'active' && x.bay === bay);
  if (!m) return null;
  return {
    mission_key: m.key,
    mission_name: t(`missions.${m.key}_name`),
    return_tick: returnTick(m),
    bay,
    ship_id: ship.shipId,
    sol_distance: m.solDistance,
    difficulty: m.difficulty,
    dispatch_tick: m.dispatchTick,
    state: m.state,
  };
}

function slots(state: GameState, t: Translate) {
  const hall = hangarRow(state);
  if (!hall) return [];
  return [0, 1, 2, 3].map((bay) => {
    const ship = state.ships.find((s) => s.bay === bay);
    const minimum = ship ? Math.max(requiredLevel(ship.shipId), bay, 1) : 0;
    const inactive = ship !== undefined && hall.level < minimum;
    return {
      bay,
      open: hall.level >= Math.max(1, bay),
      required_level: Math.max(1, bay),
      hangar_level: hall.level,
      hangar_status: hall.statusPoints,
      ship: ship
        ? {
            id: ship.id,
            ship_id: ship.shipId,
            name: shipName(ship.shipId),
            ...factsOf(ship.shipId, t),
            description: t(`ships.${shipEntry(ship.shipId)?.[0] ?? ''}_desc`),
            required_list: [
              t('colony.level_requirement', { name: t('techtree.building_hangar'), level: requiredLevel(ship.shipId) }),
            ],
            ship_state: ship.state,
            level: 0,
            status_points: ship.statusPoints,
            ap_spend: ship.apSpent,
            deliver_at_tick: ship.deliverAtTick,
            active_mission: missionView(state, ship, bay, t),
            required_hangar_level: requiredLevel(ship.shipId),
            readiness: Object.fromEntries(distances.map((d) => [d, readiness(ship.shipId, ship.statusPoints, d)])),
            inactive,
            inactive_reason: inactive ? t('colony.hangar_ship_inactive', { level: minimum }) : null,
          }
        : null,
    };
  });
}

const pending = (state: GameState) =>
  state.ships
    .filter((s) => s.bay === null)
    .map((s) => ({
      id: s.id,
      ship_id: s.shipId,
      name: shipName(s.shipId),
      ship_state: s.state,
      deliver_at_tick: s.deliverAtTick,
      pending_until_tick: s.pendingUntilTick,
      expires_at_tick: s.pendingUntilTick,
    }));

function consulRank(state: GameState): number {
  const consul = state.advisors.find((a) => a.personellId === config.advisors.trader.id);
  return consul && !isLocked(state, consul) ? consul.rank : 0;
}

function discountPerAp(state: GameState): number {
  const table: Partial<Record<string, number>> = config.game.hangar.consul_ap_discount;
  return table[String(consulRank(state))] ?? 0;
}

function rewardLabel(reward: Reward, factor: number, t: Translate): string {
  if (reward.loot_table) {
    return t('missions.reward_loot_table', {
      options: reward.loot_table.map((option) => rewardLabel(option, factor, t)).join(' / '),
    });
  }
  const scale = (value: number) => String(Math.round(value * factor));
  const parts = ['credits', 'regolith', 'compounds', 'organics', 'research_ap', 'reveal_tiles'].flatMap((key) => {
    const amount = reward[key] as number | [number, number] | undefined;
    if (amount === undefined) return [];
    const text = Array.isArray(amount) ? `${scale(amount[0])}–${scale(amount[1])}` : scale(amount);
    const one = key === 'reveal_tiles' && text === '1' ? '_one' : '';
    return [t(`missions.reward_${key}${one}`, { amount: text })];
  });
  if (reward.find_salvage) parts.push(t('missions.reward_find_salvage'));
  if (reward.trust_event !== undefined) parts.push(t('missions.reward_trust'));
  return parts.join(' + ');
}

function scales(reward: Reward): boolean {
  if (reward.loot_table?.some(scales)) return true;
  return ['credits', 'regolith', 'compounds', 'organics', 'research_ap', 'reveal_tiles'].some((k) => k in reward);
}

function targets(state: GameState, type: string, t: Translate) {
  if (type === 'knowledge') {
    return Object.entries(config.knowledge)
      .filter(([, k]) => knowledgeBlocker(state, k.id) === null)
      .map(([key, k]) => ({
        research_id: k.id,
        label: t(`techtree.knowledge_${key}`),
        level: state.knowledge.find((row) => row.researchId === k.id)?.level ?? 0,
      }));
  }
  return state.tiles
    .filter((tile) => tile.isDeepScanned)
    .sort((a, b) => a.ring - b.ring || a.q - b.q || a.r - b.r)
    .flatMap((tile) => {
      const find = FIND_TYPES.find((f) => f === tile.eventType);
      if (!find || findInFlight(state, tile.q, tile.r)) return [];
      // What each ship brings home from here.
      const carry = Object.fromEntries(
        Object.entries(config.ships).flatMap(([key, { find_salvage: brings }]) =>
          brings === null ? [] : [[key, brings === 'all' ? findLeft(tile, find) : nextLoad(tile, find)]],
        ),
      );
      return [
        {
          q: tile.q,
          r: tile.r,
          ring: tile.ring,
          find_type: find,
          res: findGoods(find) === 'compounds' ? 'CO' : 'RG',
          carry,
        },
      ];
    });
}

const familyOf = (missionKey: string): string | null =>
  Object.entries(config.path_depth.families).find(([, keys]) => keys.includes(missionKey))?.[0] ?? null;

function missionCatalog(state: GameState, t: Translate) {
  const ap = apAvailable(state);
  return Object.entries(catalog).map(([key, mission]) => {
    const distance = mission.sol_distance ?? 0;
    const gate = Array.isArray(mission.requires)
      ? undefined
      : (Object.entries(mission.requires.knowledge ?? {}) as [KnowledgeKey, number][])[0];
    const gateInfo = gate
      ? {
          knowledge: gate[0],
          knowledge_label: t(`techtree.knowledge_${gate[0]}`),
          required_level: gate[1],
          current_level: knowledgeLevel(state, gate[0]),
        }
      : null;
    let availability = gateInfo && gateInfo.current_level < gateInfo.required_level ? 'missing_knowledge' : 'ok';
    const type = mission.target_type ?? null;
    const list = type === null ? null : targets(state, type, t);
    if (list) {
      if (availability === 'ok' && list.length === 0) availability = 'missing_target';
    }
    const finds = key === FIND ? config.game.finds : null;
    const apCost = finds?.flight.ap_cost ?? missionAp(state, distance);
    const organics = finds?.organika ?? provisions(state, mission, distance);
    if (availability === 'ok' && apCost > ap) availability = 'missing_ap';
    if (availability === 'ok' && organics > state.resources.organics) availability = 'missing_organika';
    const rolls = mission.roll !== false;
    const multipliers: Record<Difficulty, number> = config.game.missions.difficulty.reward_multiplier;
    const family = familyOf(key);
    return {
      key,
      family,
      family_name: family === null ? null : t(`pathdepth.family_${family}`),
      family_level: state.training.find((x) => x.family === family)?.level ?? 0,
      family_scales: family !== null && scales(mission.reward),
      name: t(`missions.${key}_name`),
      desc: t(`missions.${key}_desc`),
      ships: mission.ships,
      sol_distance: distance,
      duration: flightSols(distance),
      /** Ships that are back at once instead. */
      at_once: finds ? mission.ships.filter((s) => !isShip(s) || config.ships[s].find_salvage === 'load') : [],
      ap_cost: apCost,
      ap_available: ap,
      organika: organics,
      organika_available: state.resources.organics,
      availability,
      gate: gateInfo,
      target_type: type,
      targets: list,
      difficulty_options: mission.difficulties.map((d) => ({
        key: d,
        label: t(`missions.difficulty_${d}`),
        chance_pct: rolls ? Math.round(departureChance(state, mission, d) * 100) : 100,
        reward_label: rewardLabel(mission.reward, yieldFactor(state, key) * (rolls ? multipliers[d] : 1), t),
      })),
      roll: rolls,
    };
  });
}

type Family = keyof typeof config.path_depth.families;

function familyState(state: GameState, key: Family) {
  const rules = config.path_depth;
  const row = state.training.find((x) => x.family === key);
  const level = row?.level ?? 0;
  const needed: Partial<Record<string, number>> = rules.levelup_ap.mission_family;
  const gates: Record<string, number> = rules.building_gate;
  const hangar = levelOf(state, HANGAR);
  const unlock = rules.family_unlock_hangar_level[key];
  const cap = rules.training_ap_cap_per_sol.base + capBonus(state, 'pilot');
  const spent = dailySpent(state, `training:${key}`);
  return {
    level,
    ap_spend: row?.apSpent ?? 0,
    ap_for_levelup: level >= rules.max_level ? 0 : (needed[String(level + 1)] ?? 0),
    level_cap: Math.min(
      rules.max_level,
      Math.max(0, ...Object.entries(gates).map(([l, required]) => (hangar >= required ? Number(l) : 0))),
    ),
    met: true,
    ap_cap: { cap, spent, remaining: Math.max(0, cap - spent) },
    unlock_level: unlock,
    locked_until: hangar < unlock ? unlock : null,
  };
}

/** The same facts as on the techtree card. */
function factsOf(shipId: number, t: Translate) {
  const key = shipEntry(shipId)?.[0] ?? '';
  return isShip(key) ? shipFacts(key, t) : {};
}

function trainingFamilies(state: GameState, t: Translate) {
  const rules = config.path_depth;
  const gates: Partial<Record<string, number>> = rules.building_gate;
  return (Object.keys(rules.families) as Family[]).map((key) => {
    const s = familyState(state, key);
    const next = gates[String(s.level + 1)];
    const need = s.locked_until ?? (next !== undefined && s.level >= s.level_cap ? next : null);
    return {
      ...s,
      key,
      name: t(`pathdepth.family_${key}`),
      gains: trainingEffects(s.level, t),
      missions: rules.families[key].map((mission) => t(`missions.${mission}_name`)),
      lock_reason:
        need === null ? null : t('pathdepth.ui_locked_building', { building: t('buildings.hangar'), level: need }),
    };
  });
}

const notFound: Res = { status: 404, body: { message: 'Not Found' } };
const invalid: Res = { status: 422, body: { message: 'invalid', errors: {} } };

function screen({ session, t }: Ctx): Res {
  if (!session.run) return notFound;
  const { state } = session.run;
  const { profile } = session;
  const rank = consulRank(state);
  const perAp = discountPerAp(state);
  const shipCosts = Object.fromEntries(
    ORDERABLE.map((id) => {
      const ship = shipEntry(id)?.[1];
      const cost = nexusPrice(state, ship?.nexus_cost ?? 0);
      return [
        id,
        {
          cost,
          delivery_ticks: nexusDelivery(state, ship?.nexus_delivery_ticks ?? 1),
          max_consul_ap: perAp > 0 ? Math.ceil(cost / perAp) : 0,
        },
      ];
    }),
  );
  return {
    body: {
      trainingFamilies: trainingFamilies(state, t),
      slots: slots(state, t),
      pendingShips: pending(state),
      shipTypes: [85, 47, 37]
        .filter((id) => reference.ships.some((s) => s.id === id && s.is_active === 1))
        .map((id) => ({ id, name: shipName(id) })),
      hasPilot: state.advisors.some((a) => a.personellId === config.advisors.pilot.id),
      shipCosts,
      consulApDiscount: perAp,
      creditDueWithRate: openTask(state, 'task_nexus_repayment', 'colony.nexus_repayment', 0) !== null,
      canUseNexusCredit:
        levelOf(state, COMMAND_CENTER) >= config.game.hangar.nexus_credit_min_cc_level &&
        nexusFavour(state, 'delivery') !== false,
      creditBlockedSols: nexusFavour(state, 'delivery') === false ? favourSolsLeft(state, 'delivery') : 0,
      creditTrust: config.game.trust.nexus_credit,
      creditTrustRisk: nextTrust(state) + config.game.trust.nexus_credit < config.game.run.trust_fail_threshold,
      debtLimit: config.game.run.nexus_debt_fail_threshold,
      debtRoom: config.game.run.nexus_debt_fail_threshold - state.run.nexusDebt,
      hasAktivierterKonsul: rank > 0,
      verfuegbareVerhandlungsAP: rank > 0 ? apAvailable(state) : 0,
      commissionedShipIds: [...new Set(state.ships.filter((s) => s.bay !== null).map((s) => s.shipId))],
      firstVisit: profile.hintsEnabled && !profile.dismissed.includes('visit_hangar'),
      missionCatalog: missionCatalog(state, t),
      broken: standsBroken(state, HANGAR),
      hangarMaxLevel: hangarMaxLevel(state),
      maxShipStatus: maxStatus(),
      damagedThresholdPct: config.game.encounter.damaged_threshold_pct,
      criticalThresholdPct: config.game.encounter.critical_threshold_pct,
      yieldPerLevelPct: Math.round(config.path_depth.yield_per_level * 100),
      trainingMaxLevel: config.path_depth.max_level,
      trainingBuildingGate: config.path_depth.building_gate,
    },
  };
}

/** The text of a refused action, with the numbers it names. */
function refusal(code: string, action: Action, state: GameState, t: Translate): string {
  if (code === 'building_broken') return t('colony.error_building_broken');
  switch (action.type) {
    case 'train':
      return code === 'training_ap_cap'
        ? t('pathdepth.error_training_ap_cap', {
            cap: config.path_depth.training_ap_cap_per_sol.base + capBonus(state, 'pilot'),
          })
        : t(`pathdepth.error_${code}`);
    case 'requestShip': {
      if (code === 'hangar_level_too_low') return t('colony.hangar_request_level_too_low');
      if (code === 'consul_required') return t('colony.hangar_consul_required');
      if (code === 'insufficient_ap') {
        return t('colony.hangar_error_insufficient_ap', { requested: action.consulAp, available: apAvailable(state) });
      }
      if (code === 'nexus_credit_cc_level') {
        return t('colony.hangar_error_nexus_credit_cc_level', {
          level: config.game.hangar.nexus_credit_min_cc_level,
          current: levelOf(state, COMMAND_CENTER),
        });
      }
      if (code === 'insufficient_credits') {
        const base = nexusPrice(state, shipEntry(action.shipId)?.[1].nexus_cost ?? 0);
        return t('colony.hangar_error_insufficient_credits', {
          need: Math.max(0, base - action.consulAp * discountPerAp(state)),
          have: state.resources.credits,
        });
      }
      return t(`colony.hangar_error_${code}`);
    }
    case 'dispatch': {
      const ship = state.ships.find((s) => s.bay === action.bay);
      if (code === 'ship_inactive' && ship) {
        return t('colony.hangar_ship_inactive', { level: Math.max(requiredLevel(ship.shipId), action.bay, 1) });
      }
      if (code === 'ship_too_worn' && ship) {
        const distance = catalog[action.missionKey]?.sol_distance ?? 0;
        const r = readiness(ship.shipId, ship.statusPoints, distance);
        return t('missions.error_ship_too_worn', { current: ship.statusPoints, wear: r.wear, ap: r.repair_ap });
      }
      if (code === 'no_nav_ap') return t('colony.hangar_dispatch_no_nav_ap');
      if (code === 'no_organika') return t('colony.hangar_dispatch_no_organika');
      if (['unknown_mission', 'no_ship_in_hangar', 'ship_not_docked'].includes(code)) {
        return t(`colony.hangar_error_${code}`);
      }
      return t(`missions.error_${code}`);
    }
    case 'repairShip':
      return code === 'ap_limit' ? t('colony.onboarding_trigger_ap_limit') : t(`colony.hangar_error_${code}`);
    default:
      return t(`colony.hangar_error_${code}`);
  }
}

function command(
  build: (ctx: Ctx, body: Fields) => Action | null,
  answer: (state: GameState, ctx: Ctx, action: Action) => Fields,
) {
  return (ctx: Ctx): Res => {
    const run = ctx.session.run;
    if (run?.state.run.status !== 'active') return notFound;
    const action = build(ctx, (ctx.body ?? {}) as Fields);
    if (!action) return invalid;
    const outcome = act(run.state, action);
    if (!outcome.ok) {
      return {
        status: 422,
        body: {
          ok: false,
          error: outcome.error,
          ...(outcome.error === 'ap_limit' ? { current: 0 } : {}),
          message: refusal(outcome.error, action, run.state, ctx.t),
        },
      };
    }
    run.state = outcome.state;
    return { body: { ok: true, ...answer(run.state, ctx, action) } };
  };
}

const resources = (state: GameState) => ({ apAvailable: apAvailable(state), organika: state.resources.organics });
const bayOf = ({ params }: Ctx): number => Number(params.bay);
const slotAt = (state: GameState, ctx: Ctx) => slots(state, ctx.t).find((s) => s.bay === bayOf(ctx)) ?? null;
const whole = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) ? value : undefined;

function findTile(state: GameState, action: Action, t: Translate) {
  if (action.type !== 'dispatch' || action.missionKey !== FIND) return null;
  const tile = state.tiles.find((x) => x.q === action.q && x.r === action.r);
  return tile ? tileView(state, tile, t) : null;
}

export const hangarRoutes: Routes = {
  'GET /hangar': screen,
  'POST /colony/hangar/request': command(
    (_ctx, body) => {
      const shipId = Number(body.ship_id);
      const consulAp = Number(body.consul_ap_spent ?? 0);
      if (!ORDERABLE.includes(shipId) || !Number.isInteger(consulAp) || consulAp < 0 || consulAp > 20) return null;
      return { type: 'requestShip', shipId, nexusCredit: Boolean(body.use_nexus_credit), consulAp };
    },
    (state, { t }) => ({
      slots: slots(state, t),
      pending: pending(state),
      credits: state.resources.credits,
      ...resources(state),
    }),
  ),
  'POST /colony/hangar/assign': command(
    (_ctx, body) => {
      const shipId = whole(body.ship_row_id);
      const bay = whole(body.bay);
      if (shipId === undefined || shipId < 1 || bay === undefined || bay < 0 || bay > 3) return null;
      return { type: 'assignShip', shipId, bay };
    },
    (state, { t }) => ({ slots: slots(state, t), pending: pending(state) }),
  ),
  'POST /colony/hangar/:bay/dispatch': command(
    (ctx, body) => {
      const difficulty = body.difficulty;
      if (typeof body.mission_key !== 'string') return null;
      if (difficulty !== 'easy' && difficulty !== 'normal' && difficulty !== 'hard') return null;
      const target = (body.target ?? {}) as Fields;
      const [q, r, researchId] = [whole(target.q), whole(target.r), whole(target.research_id)];
      return {
        type: 'dispatch',
        bay: bayOf(ctx),
        missionKey: body.mission_key,
        difficulty,
        ...(q === undefined ? {} : { q }),
        ...(r === undefined ? {} : { r }),
        ...(researchId === undefined ? {} : { researchId }),
      };
    },
    (state, ctx, action) => ({
      slot: slotAt(state, ctx),
      tile: findTile(state, action, ctx.t),
      ...resources(state),
    }),
  ),
  'POST /colony/hangar/:bay/recall': command(
    (ctx) => ({ type: 'recall', bay: bayOf(ctx) }),
    (state, ctx) => ({ slot: slotAt(state, ctx) }),
  ),
  'POST /colony/hangar/:bay/repair': command(
    (ctx) => ({ type: 'repairShip', bay: bayOf(ctx) }),
    (state, ctx) => ({ slot: slotAt(state, ctx), ...resources(state) }),
  ),
  'POST /colony/path-depth/mission_family/:key/invest': command(
    ({ params }, body) => {
      const ap = Number(body.ap ?? 1);
      return Number.isInteger(ap) && ap >= 1 ? { type: 'train', family: params.key ?? '', ap } : null;
    },
    (state, { params }, action) => {
      const s = familyState(state, params.key as Family);
      return {
        level: s.level,
        ap_spend: s.ap_spend,
        ap_for_levelup: s.ap_for_levelup,
        // A level was finished exactly when the progress starts over.
        leveled_up: action.type === 'train' && s.ap_spend === 0,
        wasted: 0,
        level_cap: s.level_cap,
        ap_cap: s.ap_cap,
        ...{ apAvailable: apAvailable(state) },
      };
    },
  ),
};
