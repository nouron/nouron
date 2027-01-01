// Colony actions: building, repair, exploring, knowledge, advisors.
// The order of the checks decides which error the player sees: keep it as in PHP.
import { answerSanction, settleSanction } from './objectives.ts';
import { type ActionResult, RuleError, transact } from '../action.ts';
import { buildingById, buildings, config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState, Tile } from '../state.ts';
import { advisorId, apAvailable, capBonus, spendAp, isLocked } from './ap.ts';
import {
  type Building,
  freeSupply,
  levelOf,
  levelupAp,
  levelupRegolith,
  placementCost,
  repairStep,
  reservesFirstLevel,
  statusValue,
  supplyCap,
  isBroken,
  standsBroken,
} from './economy.ts';
import { BAR, BIO_FACILITY, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB, UPLINK_STATION } from './ids.ts';
import {
  activeVoucher,
  addKnowledgeAp,
  dailySpent,
  discountedBuildingAp,
  knowledgeLevel,
  levelUpKnowledge,
  type ResearchResult,
  recordDaily,
  raiseWaitingKnowledge,
} from './knowledge.ts';
import { colonyZone } from './map.ts';
import { advanceRun } from './run.ts';
import { meet } from './cantina.ts';
import {
  acceptEncounter,
  acceptOffer,
  askStory,
  converse,
  negotiate,
  resolveConcern,
  resolveInformation,
  talkToBartender,
} from './cantinaActions.ts';
import { openHomeChannel } from './homeChannel.ts';
import { answerRequest } from './nexusRequests.ts';
import { deepScan, salvageFind, stipend, teardown } from './colonyActions.ts';
import { train } from './training.ts';
import { unlockCodex } from './codex.ts';
import { secure } from './encounters.ts';
import { assignShip, type Difficulty, dispatch, ensureGiftDrone, recall, repairShip, requestShip } from './hangar.ts';
import { buyItem, openMerchant } from './merchant.ts';
import { deliver, repay } from './nexus.ts';
import { economyTick } from './tick.ts';
import { importCompounds, importDelayed } from './trade.ts';
import { booked } from './ledger.ts';

export type Action =
  | { type: 'explore'; q: number; r: number }
  | { type: 'place'; buildingId: number; q: number; r: number }
  | { type: 'invest'; buildingId: number; instanceId: number; ap: number }
  | { type: 'repair'; buildingId: number; instanceId: number }
  | { type: 'hire'; personellId: number }
  | { type: 'fire'; personellId: number }
  | { type: 'promote'; personellId: number }
  | { type: 'research'; id: number; order: 'add' | 'levelup'; ap: number }
  | { type: 'secure'; buildingId: number; instanceId: number }
  | { type: 'deliver' }
  | { type: 'repay' }
  | { type: 'requestShip'; shipId: number; nexusCredit: boolean; consulAp: number }
  | { type: 'assignShip'; shipId: number; bay: number }
  | {
      type: 'dispatch';
      bay: number;
      missionKey: string;
      difficulty: Difficulty;
      researchId?: number;
      q?: number;
      r?: number;
    }
  | { type: 'train'; family: string; ap: number }
  | { type: 'recall'; bay: number }
  | { type: 'repairShip'; bay: number }
  | { type: 'importCompounds'; amount: number }
  | { type: 'importDelayed'; resourceId: number; amount: number }
  | { type: 'acceptOffer'; offer: number; characterSlug?: string | null }
  | { type: 'negotiate'; offer: number }
  | { type: 'acceptEncounter'; encounter: number }
  | { type: 'resolveConcern'; concern: number; knowledgeId?: number | null }
  | { type: 'resolveInformation'; encounter: number; knowledgeId?: number | null }
  | { type: 'askStory' }
  | { type: 'converse'; character: string; ap: number }
  | { type: 'talkToBartender'; knowledgeId: number }
  | { type: 'buyItem'; visit: number; item: string }
  | { type: 'openMerchant' }
  | { type: 'deepScan'; q: number; r: number }
  | { type: 'salvage'; q: number; r: number }
  | { type: 'stipend'; tier: string }
  | { type: 'openHomeChannel' }
  | { type: 'answerRequest'; accept: boolean }
  | { type: 'leveldown'; buildingId: number; instanceId: number }
  | { type: 'answerSanction'; choice: 'fee' | 'advisor'; personellId?: number }
  | { type: 'endSol' };

export interface ActionInfo {
  applied?: number;
  stoppedBy?: string;
  leveledUp?: boolean;
  blocked?: string;
}

/** Path building -> the advisor it enables. */
const PATH_ADVISORS = new Map<number, keyof typeof config.advisors>([
  [SCIENCELAB, 'scientist'],
  [HANGAR, 'pilot'],
  [BAR, 'trader'],
]);

function fail(code: string): never {
  throw new RuleError(code);
}

const findBuilding = (state: GameState, buildingId: number, instanceId: number): Building | undefined =>
  state.buildings.find((b) => b.buildingId === buildingId && b.instanceId === instanceId);

const findTile = (state: GameState, q: number, r: number): Tile =>
  state.tiles.find((t) => t.q === q && t.r === r) ?? fail('tile_not_found');

const agrardomPlaced = (state: GameState): boolean =>
  state.buildings.some((b) => b.buildingId === BIO_FACILITY && b.tileX !== null);

const freeExploreOpen = (state: GameState): boolean =>
  knowledgeLevel(state, 'cartography') >= config.knowledge.cartography.free_explore_from_level &&
  dailySpent(state, 'free:explore') === 0;

/** Whether the next exploration costs no AP: once per Sol with Kartografie, or Lenn's route. */
export const nextExploreFree = (state: GameState): boolean => freeExploreOpen(state) || state.cantina.navVoucherActive;

function explore(state: GameState, { q, r }: { q: number; r: number }): ActionInfo {
  const tile = findTile(state, q, r);
  if (tile.isExplored) fail('already_explored');
  const perRing: Partial<Record<string, number>> = config.game.colony.explore_cost_per_ring;
  const free = freeExploreOpen(state);
  // Lenn's navigation discount waits while the free exploration of the day is open.
  const voucher = !free && state.cantina.navVoucherActive;
  const cost = free || voucher ? 0 : (perRing[String(tile.ring)] ?? config.game.colony.explore_cost_default);
  if (apAvailable(state) < cost) fail('no_nav_ap');

  tile.isExplored = true;
  if (free) recordDaily(state, 'free:explore', 1);
  if (voucher) state.cantina.navVoucherActive = false;
  if (cost > 0) spendAp(state, cost);
  record(state, 'colony.tile_explored');
  return {};
}

function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  const dq = q2 - q1;
  const dr = r2 - r1;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** The n-th path building needs command center level n + offset. */
function pathGateBlocks(state: GameState, buildingId: number): boolean {
  if (!PATH_ADVISORS.has(buildingId)) return false;
  const placed = state.buildings.filter((b) => PATH_ADVISORS.has(b.buildingId) && b.tileX !== null);
  if (placed.some((b) => b.buildingId === buildingId)) return false;
  const required = placed.length + 1 + config.game.path_building_gate.cc_level_offset;
  return levelOf(state, COMMAND_CENTER) < required;
}

function place(state: GameState, { buildingId, q, r }: { buildingId: number; q: number; r: number }): ActionInfo {
  const tile = findTile(state, q, r);
  if (q === 0 && r === 0) fail('tile_occupied');
  const isHarvester = buildingId === HARVESTER;
  if (!isHarvester) {
    if (tile.isScenery) fail('tile_not_buildable');
    if (!tile.isColonyZone) fail('tile_outside_colony');
  }
  // Before everything that would tell what lies under the fog.
  if (!tile.isExplored) fail('not_explored');
  if (tile.eventType?.startsWith('find_') && !(tile.isDeepScanned && tile.eventType === 'find_false')) {
    fail('tile_has_find');
  }
  if (isHarvester) {
    if (!tile.tileType.startsWith('regolith_')) fail('harvester_needs_regolith');
  } else if (tile.tileType !== 'terrain_empty') fail('tile_not_buildable');
  if (state.buildings.some((b) => b.tileX === q && b.tileY === r)) fail('tile_occupied');

  const building = buildings.find((b) => b.id === buildingId) ?? fail('building_not_found');
  const instanced = building.isInstanced;
  const existing = isHarvester || !instanced ? findBuilding(state, buildingId, 1) : undefined;
  if (!isHarvester && existing && existing.tileX !== null) fail('building_already_placed');

  const isMove = isHarvester && existing !== undefined && existing.tileX !== null;
  if (isMove && existing.pendingUntilTick !== null && existing.pendingUntilTick >= state.tick) {
    fail('harvester_in_transit');
  }

  const isPath = PATH_ADVISORS.has(buildingId);
  const neededCc = building.requiredBuildingId === COMMAND_CENTER ? (building.requiredBuildingLevel ?? 0) : 0;
  if (levelOf(state, COMMAND_CENTER) < neededCc && !isPath) fail('build_cc_required');
  if (isPath && !agrardomPlaced(state)) fail('agrardom_required');
  if (pathGateBlocks(state, buildingId)) fail('path_building_gate');

  const apCost =
    isMove && existing.tileX !== null && existing.tileY !== null
      ? Math.max(1, hexDistance(existing.tileX, existing.tileY, q, r) * config.game.harvester.relocate_ap_per_hex)
      : 1;
  if (apAvailable(state) < apCost) fail('ap_limit');

  const cost = placementCost(buildingId);
  if (!isHarvester) {
    if (cost.regolith > state.resources.regolith || cost.compounds > state.resources.compounds) {
      fail('resource_limit');
    }
    if (building.supplyCost > 0 && freeSupply(state) < building.supplyCost) fail('supply_limit');
  }

  if (existing) {
    if (existing.tileX === null) {
      existing.apSpent = Math.max(existing.apSpent, 1);
      existing.placedAtTick = state.tick;
    }
    if (isMove) {
      existing.pendingUntilTick = state.tick;
      // Moving away ends a geological instability.
      existing.outageUntilTick = null;
      existing.placedAtTick = state.tick;
    }
    existing.tileX = q;
    existing.tileY = r;
  } else {
    const instances = state.buildings.filter((b) => b.buildingId === buildingId).map((b) => b.instanceId);
    state.buildings.push({
      buildingId,
      instanceId: instanced && !isHarvester ? Math.max(0, ...instances) + 1 : 1,
      level: 0,
      statusPoints: building.maxStatusPoints,
      apSpent: 1,
      tileX: q,
      tileY: r,
      pendingUntilTick: null,
      placedAtTick: state.tick,
      outageUntilTick: null,
      apCapTick: null,
      apCapSpent: 0,
    });
  }
  spendAp(state, apCost);
  state.resources.regolith -= cost.regolith;
  booked('build_place', -cost.regolith);
  state.resources.compounds -= cost.compounds;
  record(state, 'colony.building_placed', {
    building_id: buildingId,
    instance_id: existing
      ? existing.instanceId
      : Math.max(0, ...state.buildings.filter((b) => b.buildingId === buildingId).map((b) => b.instanceId)),
  });
  return {};
}

/** One AP into a level-up. All checks come before the first change. */
function investOnce(state: GameState, buildingId: number, instanceId: number): boolean {
  const row = findBuilding(state, buildingId, instanceId) ?? fail('building_not_found');
  if (isBroken(row)) fail('building_broken');
  const isCc = buildingId === COMMAND_CENTER;
  if (isCc && row.level === 1 && !agrardomPlaced(state)) fail('agrardom_required');
  if (apAvailable(state) < 1) fail('ap_limit');

  const building = buildingById(buildingId);
  if (building.maxLevel !== null && row.level >= building.maxLevel) fail('max_level_reached');
  if (!isCc && levelOf(state, COMMAND_CENTER) < row.level + 1 - config.game.building_cc_level_offset) {
    fail('building_cc_gate');
  }
  if (
    !reservesFirstLevel(row) &&
    !isCc &&
    buildingId !== HOUSING &&
    building.supplyCost > 0 &&
    freeSupply(state) < building.supplyCost
  ) {
    fail('supply_limit');
  }
  const cap = config.game.build.ap_cap_per_sol.base + capBonus(state, 'engineer');
  const spentToday = row.apCapTick === state.tick ? row.apCapSpent : 0;
  if (spentToday >= cap) fail('building_ap_cap');

  // The Regolith of a level is due with its first AP; the first level was paid when placing.
  const regolith = row.apSpent === 0 && !reservesFirstLevel(row) ? levelupRegolith(buildingId, row.level + 1) : 0;
  if (regolith > state.resources.regolith) fail('resource_limit');

  const needed = discountedBuildingAp(state, levelupAp(buildingId, row.level + 1));
  row.apSpent = Math.min(row.apSpent + 1, needed);
  row.apCapTick = state.tick;
  row.apCapSpent = spentToday + 1;
  spendAp(state, 1);
  state.resources.regolith -= regolith;
  booked(isCc ? 'cc_upgrade' : 'build_levelup', -regolith);

  const apSpent = row.apSpent;
  const leveledUp = apSpent >= needed;
  if (leveledUp) {
    const voucher = activeVoucher(state);
    if (voucher) voucher.consumed = true;
    row.level += 1;
    row.apSpent = 0;
    row.statusPoints = building.maxStatusPoints;
    state.resources.supply = supplyCap(state);
    state.trustEvents.push({ tick: state.tick + 1, type: 'building_level_up' });
    raiseWaitingKnowledge(state);
    if (buildingId === HANGAR) ensureGiftDrone(state);
    if (buildingId === BAR) {
      unlockCodex(state, 'bartender');
      meet(state, 'bartender');
    }
  }
  record(state, 'colony.building_invested', {
    building_id: buildingId,
    instance_id: row.instanceId,
    ap_spend: apSpent,
    level_up: leveledUp,
    new_level: row.level,
  });
  if (leveledUp && isCc) {
    const zone = colonyZone(state.tiles, row.level);
    for (const t of state.tiles) {
      t.isColonyZone = zone.has(`${t.q},${t.r}`);
      t.isExplored ||= t.isColonyZone;
    }
  }
  return leveledUp;
}

function invest(state: GameState, a: { buildingId: number; instanceId: number; ap: number }): ActionInfo {
  if (!Number.isInteger(a.ap) || a.ap < 1 || a.ap > 20) fail('invalid_ap');
  let applied = 0;
  let leveledUp = false;
  while (applied < a.ap && !leveledUp) {
    try {
      leveledUp = investOnce(state, a.buildingId, a.instanceId);
    } catch (error) {
      if (applied === 0 || !(error instanceof RuleError)) throw error;
      return { applied, stoppedBy: error.message, leveledUp };
    }
    applied++;
  }
  return { applied, leveledUp };
}

/** AP the next building repair costs; nothing while Aldra's help lasts. */
export const repairAp = (state: GameState): number => (state.cantina.story.left.founder > 0 ? 0 : 1);

function repair(state: GameState, a: { buildingId: number; instanceId: number }): ActionInfo {
  const ap = repairAp(state);
  if (apAvailable(state) < ap) fail('ap_limit');
  const row = findBuilding(state, a.buildingId, a.instanceId) ?? fail('building_not_found');
  if (row.level < 1) fail('repair_under_construction');
  const max = buildingById(a.buildingId).maxStatusPoints;
  if (row.statusPoints >= max) fail('repair_full');
  const { sp, regolith } = repairStep(row);
  if (regolith > state.resources.regolith) fail('repair_no_regolith');

  row.statusPoints = statusValue(Math.min(row.statusPoints + sp, max));
  state.resources.regolith -= regolith;
  booked('repair', -regolith);
  spendAp(state, ap);
  const { left } = state.cantina.story;
  if (left.founder > 0) left.founder--;
  record(state, 'colony.building_repaired', {
    building_id: a.buildingId,
    instance_id: row.instanceId,
    status_points: row.statusPoints,
    max_status_points: max,
  });
  return {};
}

function hire(state: GameState, { personellId }: { personellId: number }): ActionInfo {
  const [key, advisor] =
    Object.entries(config.advisors).find(([, a]) => a.id === personellId) ?? fail('unknown_advisor');
  if (state.advisors.some((a) => a.personellId === personellId)) fail('duplicate');
  if (state.dismissed.some((d) => d.personellId === personellId && d.tick === state.tick)) fail('dismissed_this_tick');
  if (state.advisors.length >= Math.min(levelOf(state, COMMAND_CENTER), config.game.advisor.max_slots)) {
    fail('slot_full');
  }
  for (const [buildingId, type] of PATH_ADVISORS) {
    if (type !== key) continue;
    const built = state.buildings.some((b) => b.buildingId === buildingId && b.level > 0 && b.tileX !== null);
    if (!built) fail('path_building_missing');
  }
  if (advisor.credits > state.resources.credits) fail('insufficient_credits');

  state.resources.credits -= advisor.credits;
  state.advisors.push({
    personellId: advisorId(key as keyof typeof config.advisors),
    rank: 1,
    activeTicks: 0,
    lockedUntilTick: null,
  });
  record(
    state,
    'techtree.advisor_hired',
    {
      advisor_type: key,
      credits_cost: advisor.credits,
    },
    state.tick + 1,
  );
  return {};
}

function fire(state: GameState, { personellId }: { personellId: number }): ActionInfo {
  const index = state.advisors.findIndex((a) => a.personellId === personellId);
  const advisor = state.advisors[index] ?? fail('advisor_not_found');
  // Otherwise dismissing and rehiring would end a sanction early.
  if (isLocked(state, advisor) || state.sanction?.personellId === personellId) fail('advisor_locked');
  state.advisors.splice(index, 1);
  state.dismissed.push({ personellId, tick: state.tick });
  return {};
}

function research(state: GameState, a: { id: number; order: string; ap: number }): ResearchResult {
  if (a.order === 'levelup') return levelUpKnowledge(state, a.id);
  if (a.order !== 'add') fail('unknown_order');
  // No upper bound: PHP lowers the amount until it fits the pool and the daily cap.
  if (!Number.isInteger(a.ap) || a.ap < 1) fail('invalid_ap');
  return addKnowledgeAp(state, a.id, a.ap);
}

function promote(state: GameState, { personellId }: { personellId: number }): ActionInfo {
  const advisor = state.advisors.find((a) => a.personellId === personellId) ?? fail('not_found');
  if (advisor.rank >= 3) fail('max_rank');
  const thresholds: Partial<Record<string, number>> = config.game.advisor.rank_thresholds;
  const threshold = thresholds[String(advisor.rank)];
  if (threshold === undefined || advisor.activeTicks < threshold) fail('not_eligible');
  const costs: Partial<Record<string, number>> = config.game.advisor.promotion_costs;
  const cost = costs[String(advisor.rank + 1)] ?? 0;
  if (state.resources.credits < cost) fail('insufficient_credits');

  state.resources.credits -= cost;
  advisor.rank += 1;
  return {};
}

/** What needs a working hangar, cantina or uplink station. Ships already out may still be called back. */
const WORKPLACE: Partial<Record<Action['type'], number>> = {
  requestShip: HANGAR,
  assignShip: HANGAR,
  dispatch: HANGAR,
  repairShip: HANGAR,
  train: HANGAR,
  acceptOffer: BAR,
  negotiate: BAR,
  acceptEncounter: BAR,
  resolveConcern: BAR,
  resolveInformation: BAR,
  converse: BAR,
  talkToBartender: BAR,
  buyItem: BAR,
  openMerchant: BAR,
  importCompounds: UPLINK_STATION,
  importDelayed: UPLINK_STATION,
  deliver: UPLINK_STATION,
  repay: UPLINK_STATION,
  openHomeChannel: UPLINK_STATION,
};

export function act(state: GameState, action: Action): ActionResult<ActionInfo> {
  return transact(state, action, (draft, a): ActionInfo => {
    if (draft.run.status !== 'active') fail('run_not_started');
    const workplace = WORKPLACE[a.type];
    if (workplace !== undefined && standsBroken(draft, workplace)) fail('building_broken');
    switch (a.type) {
      case 'explore':
        return explore(draft, a);
      case 'place':
        return place(draft, a);
      case 'invest':
        return invest(draft, a);
      case 'repair':
        return repair(draft, a);
      case 'hire':
        return hire(draft, a);
      case 'fire':
        return fire(draft, a);
      case 'promote':
        return promote(draft, a);
      case 'secure':
        secure(draft, a.buildingId, a.instanceId);
        return {};
      case 'train':
        train(draft, a.family, a.ap);
        return {};
      case 'deepScan':
        deepScan(draft, a.q, a.r);
        return {};
      case 'salvage':
        salvageFind(draft, a.q, a.r);
        return {};
      case 'answerRequest':
        answerRequest(draft, a.accept);
        return {};
      case 'openHomeChannel':
        openHomeChannel(draft);
        return {};
      case 'stipend':
        stipend(draft, a.tier);
        return {};
      case 'leveldown':
        teardown(draft, a.buildingId, a.instanceId);
        return {};
      case 'deliver':
        deliver(draft);
        return {};
      case 'repay':
        repay(draft);
        return {};
      case 'requestShip':
        requestShip(draft, a);
        return {};
      case 'assignShip':
        assignShip(draft, a.shipId, a.bay);
        return {};
      case 'dispatch':
        dispatch(draft, a);
        return {};
      case 'recall':
        recall(draft, a.bay);
        return {};
      case 'repairShip':
        repairShip(draft, a.bay);
        return {};
      case 'importCompounds':
        importCompounds(draft, a.amount);
        return {};
      case 'importDelayed':
        importDelayed(draft, a.resourceId, a.amount);
        return {};
      case 'acceptOffer':
        acceptOffer(draft, a.offer, a.characterSlug ?? null);
        return {};
      case 'negotiate':
        negotiate(draft, a.offer);
        return {};
      case 'acceptEncounter':
        acceptEncounter(draft, a.encounter);
        return {};
      case 'resolveConcern':
        resolveConcern(draft, a.concern, a.knowledgeId ?? null);
        return {};
      case 'resolveInformation':
        resolveInformation(draft, a.encounter, a.knowledgeId ?? null);
        return {};
      case 'askStory':
        askStory(draft);
        return {};
      case 'converse':
        converse(draft, a.character, a.ap);
        return {};
      case 'talkToBartender':
        talkToBartender(draft, a.knowledgeId);
        return {};
      case 'buyItem':
        buyItem(draft, a.visit, a.item);
        return {};
      case 'openMerchant':
        openMerchant(draft);
        return {};
      case 'answerSanction':
        answerSanction(draft, a.choice, a.personellId);
        return {};
      case 'endSol':
        settleSanction(draft);
        economyTick(draft);
        advanceRun(draft);
        record(draft, 'run.sol_advanced');
        return {};
      case 'research':
        return research(draft, a);
    }
  });
}
