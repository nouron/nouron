// The ordered rule list: the first rule that finds a candidate acts (port of the PHP BotStrategy).
import { isLocked } from '../src/rules/ap.ts';
import { sanctionOpen, sanctionTerms } from '../src/rules/objectives.ts';
import { stormOutlook } from '../src/api/actions.ts';
import { buildingById, config } from '../src/data.ts';
import { capBonus } from '../src/rules/ap.ts';
import { curveYield, knowledgeBlocker, dailySpent } from '../src/rules/knowledge.ts';
import { levelupAp, levelupRegolith, placementCost, reservesFirstLevel, workingLevel } from '../src/rules/economy.ts';
import {
  BAR,
  BIO_FACILITY,
  COMMAND_CENTER,
  HANGAR,
  HARVESTER,
  HOUSING,
  TRADING_POST,
  UPLINK_STATION,
} from '../src/rules/ids.ts';
import { presentCharacters } from '../src/rules/presence.ts';
import { consulRank, importDelay, unitPrice } from '../src/rules/trade.ts';
import { storyFigure } from '../src/rules/cantina.ts';
import { act, repairAp } from '../src/rules/actions.ts';
import { creditsNet } from '../src/api/commandCenter.ts';
import { fixedPrice, getAmount, negotiateChance } from '../src/rules/cantinaActions.ts';
import { nexusPrice } from '../src/rules/nexusEffects.ts';
import { foodNeed, nextTrust, organicsBalance, staffingShare } from '../src/rules/tick.ts';
import type { Tile } from '../src/state.ts';
import type { Answer, BotSession } from './session.ts';
import type { Compounds } from './profile.ts';
import * as w from './world.ts';

export interface Rule {
  name: string;
  when(b: BotSession): Promise<unknown>;
  do(b: BotSession, candidate: unknown): Promise<Answer>;
}

/** null or false: the rule does not apply. */
function rule<T>(
  name: string,
  when: (b: BotSession) => T | null | false | Promise<T | null | false>,
  act: (b: BotSession, candidate: T) => Promise<Answer>,
): Rule {
  return { name, when: (b) => Promise.resolve(when(b)), do: (b, c) => act(b, c as T) };
}

export const HIRE_ORDER = [35, 36, 89, 92];
const CREDIT_MISSIONS: [string, string][] = [
  'mission_escort_convoy',
  'mission_trade_convoy',
  'mission_perimeter_patrol',
  'mission_aid_transport',
  'mission_courier_run',
].map((key) => [key, 'normal']);
const COMPOUNDS_SCARCE_BELOW = 50;
const COMPOUNDS_IMPORT_CREDIT_FLOOR = 1000;
const COLONISTS_EXHAUSTED_BELOW = 2;

interface Mission {
  sol_distance?: number;
  difficulties: string[];
  ships: string[];
  target_type?: string;
  requires?: { knowledge?: Record<string, number>; target?: string };
  extra_cost?: { organics?: number };
}
const catalog = config.missions.catalog as unknown as Record<string, Mission>;
const taskParams = (key: string): Record<string, unknown> =>
  (config.game.run.tasks as unknown as Record<string, Record<string, unknown>>)[key] ?? {};

interface Building {
  building_id: number;
  supply_cost: number;
  locked?: boolean;
}
const availableBuildings = async (b: BotSession): Promise<Building[]> =>
  ((await b.peek('/colony/buildings/available')).body['buildings'] as Building[] | undefined) ?? [];

// --- reserves -------------------------------------------------------------

function ccResearchReserve(b: BotSession): number {
  if (w.runPhase(b) < 2) return 0;
  const cc = w.rows(b, COMMAND_CENTER)[0];
  if (!cc || w.maxLevelReached(cc)) return 0;
  const { eligible, ccBlocked } = w.researchable(b);
  if (eligible.length > 0 || !ccBlocked) return 0;
  return w.regolithDue(cc);
}

const regolithReserve = (b: BotSession, withHold = true): number =>
  Math.max(ccResearchReserve(b), w.deliveryReserve(b, 'regolith'), withHold ? b.regolithHold : 0);

const fitsAbove = (b: BotSession, reserve: number, spend: number): boolean =>
  reserve === 0 || spend === 0 || w.regolith(b) - spend >= reserve;

export const keepsDeliveryRegolith = (b: BotSession, spend: number): boolean =>
  spend === 0 || fitsAbove(b, w.deliveryReserve(b, 'regolith'), spend);

function cheapestPendingPathCost(b: BotSession): number | null {
  const open = w.PATH_IDS.filter((id) => !w.isPlaced(b, id));
  return open.length === 0 ? null : Math.min(...open.map((id) => placementCost(id).regolith));
}

const creditReserveBuffer = (savings: number): number =>
  Math.round(Number(taskParams('task_credit_reserve')['threshold'] ?? 4000) * (1.1 + 0.4 * savings));

function spendableCredits(b: BotSession): number {
  if (!w.activeObjective(b, 'task_credit_reserve')) return w.credits(b);
  return w.credits(b) - creditReserveBuffer(b.profile.savingsAggressiveness);
}

const creditReserveGuardBlocks = (b: BotSession): boolean =>
  w.activeObjective(b, 'task_credit_reserve') && w.credits(b) < creditReserveBuffer(b.profile.savingsAggressiveness);

function promotionReserve(b: BotSession): number {
  if (b.profile.horizon <= 1 || !w.activeObjective(b, 'task_senior_advisors')) return 0;
  const costs: Partial<Record<string, number>> = config.game.advisor.promotion_costs;
  return Math.max(0, ...b.state.advisors.filter((a) => a.rank < 3).map((a) => costs[String(a.rank + 1)] ?? 0));
}

// --- own harvest ----------------------------------------------------------

/** Null: this player does not mind buying food. Hunger costs the trust that prosperity needs. */
function ownHarvestRoom(b: BotSession, focused?: boolean): number | null {
  const fed = ['task_self_sufficiency', 'task_colony_prosperity'];
  const cares = (t: string) => ((t === fed[0] ? focused : undefined) ?? w.preparesFor(b, t)) && w.activeObjective(b, t);
  if (!fed.some(cares)) return null;
  const { harvest, need } = organicsBalance(b.state);
  return harvest - need;
}

export function outgrowsOwnHarvest(b: BotSession, id: number, workplaces: number, focused?: boolean): boolean {
  if (workplaces <= 0 || [BIO_FACILITY, HOUSING, COMMAND_CENTER].includes(id)) return false;
  const room = ownHarvestRoom(b, focused);
  return room !== null && workplaces / Math.max(1, config.game.food.supply_per_eater) > room;
}

// --- phase 1 --------------------------------------------------------------

function phase1BuildingsOpen(b: BotSession): boolean {
  if (w.runPhase(b) !== 1) return false;
  return (
    w.ccLevel(b) < 2 ||
    ![HARVESTER, HOUSING, BIO_FACILITY, UPLINK_STATION].every((id) => w.level(b, id) >= 1) ||
    !w.PATH_IDS.some((id) => w.level(b, id) >= 1)
  );
}

function phase1SupplyBlocked(b: BotSession): boolean {
  const missing = [
    ...(w.isPlaced(b, UPLINK_STATION) ? [] : [UPLINK_STATION]),
    ...(w.PATH_IDS.some((id) => w.isPlaced(b, id)) ? [] : w.PATH_IDS),
  ];
  return missing.length > 0 && Math.min(...missing.map((id) => buildingById(id).supplyCost)) > w.supplyFree(b);
}

export function phase1Allows(b: BotSession, id: number, targetLevel: number): boolean {
  if (!phase1BuildingsOpen(b)) return true;
  if (id === COMMAND_CENTER) return targetLevel <= 2;
  const required = [HARVESTER, HOUSING, BIO_FACILITY, UPLINK_STATION, ...w.PATH_IDS];
  if (required.includes(id) && targetLevel <= 1) return true;
  return id === HOUSING && phase1SupplyBlocked(b);
}

export function phase1AllowsPlacement(b: BotSession, id: number): boolean {
  if (!phase1BuildingsOpen(b)) return true;
  if (w.PATH_IDS.includes(id)) return !w.PATH_IDS.some((p) => w.isPlaced(b, p));
  if (id === HOUSING) return !w.isPlaced(b, HOUSING) || phase1SupplyBlocked(b);
  return [BIO_FACILITY, UPLINK_STATION].includes(id);
}

// --- repairs and storm ----------------------------------------------------

const REPAIR_CRITICAL_PCT = 0.3;
const REPAIR_MAINTENANCE_PCT = 0.6;
const repairClickRegolith = (): number => config.game.repair.sp_per_click * config.game.repair.regolith_per_sp;
const share = (row: w.Row): number => row.statusPoints / buildingById(row.buildingId).maxStatusPoints;

/** Self-sufficiency starts over after one bad Sol: what feeds and houses the colonists matters most then. */
const guardsHarvest = (b: BotSession): boolean =>
  w.preparesFor(b, 'task_self_sufficiency') && w.activeObjective(b, 'task_self_sufficiency');
const HARVEST_ORDER = [BIO_FACILITY, HOUSING];
const REPAIR_GUARDED_PCT = 0.9;

function repairCandidate(b: BotSession, below: number, mayPay: boolean): w.Row | null {
  const apOnly = [COMMAND_CENTER, HARVESTER];
  const canPay = mayPay && w.regolith(b) >= repairClickRegolith();
  const guarded = guardsHarvest(b) ? HARVEST_ORDER : [];
  return (
    b.state.buildings
      .filter((r) => {
        if (r.tileX === null && r.buildingId !== COMMAND_CENTER) return false;
        const limit = below === REPAIR_MAINTENANCE_PCT && guarded.includes(r.buildingId) ? REPAIR_GUARDED_PCT : below;
        if (r.level < 1 || r.statusPoints >= buildingById(r.buildingId).maxStatusPoints * limit) return false;
        if (r.buildingId === HARVESTER) {
          const tile = w.tileAt(b, r.tileX, r.tileY);
          if (!w.regolithTile(tile) || (tile.resourceAmount ?? 0) <= 0) return false;
        }
        return canPay || apOnly.includes(r.buildingId);
      })
      .sort(
        w.by((r) => [share(r), [COMMAND_CENTER, HOUSING].includes(r.buildingId) ? 0 : 1, r.buildingId, r.instanceId]),
      )[0] ?? null
  );
}

function maintenanceMaySpendRegolith(b: BotSession): boolean {
  if (b.state.advisors.length < 3) {
    const pending = cheapestPendingPathCost(b);
    if (pending !== null && w.regolith(b) < pending) return false;
  }
  return fitsAbove(b, ccResearchReserve(b), repairClickRegolith());
}

export function secureCandidate(b: BotSession) {
  const front = stormOutlook(b.state, (key) => key);
  if (!front || front.cap_left < 1 || w.ap(b) < front.secure_cost) return null;
  if (b.profile.horizon <= 1 && front.sols_left > 1) return null;
  const shares = new Map(
    b.state.buildings.filter((r) => r.level > 0).map((r) => [`${r.buildingId}:${r.instanceId}`, share(r)]),
  );
  const guarded = guardsHarvest(b) ? HARVEST_ORDER : [];
  const rank = (id: number) => (guarded.includes(id) ? guarded.indexOf(id) : guarded.length);
  return (
    front.buildings
      .filter((r) => !r.secured)
      .sort(
        w.by((r) => [
          rank(r.building_id),
          shares.get(`${r.building_id}:${r.instance_id}`) ?? 1,
          r.building_id,
          r.instance_id,
        ]),
      )[0] ?? null
  );
}

/**
 * A building in good shape loses no level in a storm, and a few repairs cost less than the level.
 * The most expensive level goes first.
 */
export function repairBeforeStorm(b: BotSession): w.Row | null {
  if (b.profile.horizon <= 1 || w.ap(b) < repairAp(b.state) || w.regolith(b) < repairClickRegolith()) return null;
  const front = stormOutlook(b.state, (key) => key);
  if (!front) return null;
  const secured = new Set(
    front.buildings.filter((r) => r.secured).map((r) => `${String(r.building_id)}:${String(r.instance_id)}`),
  );
  const levelCost = (r: w.Row) => levelupAp(r.buildingId, r.level);
  return (
    b.state.buildings
      .filter((r) => {
        if (r.level < 1 || r.buildingId === HARVESTER || secured.has(`${String(r.buildingId)}:${String(r.instanceId)}`))
          return false;
        const { maxStatusPoints: max, decayRate } = buildingById(r.buildingId);
        const missing =
          max * config.game.encounter.damaged_threshold_pct + decayRate * (front.sols_left + 1) - r.statusPoints;
        return missing > 0 && Math.ceil(missing / config.game.repair.sp_per_click) <= levelCost(r);
      })
      .sort(w.by((r) => [-levelCost(r), -share(r), r.buildingId, r.instanceId]))[0] ?? null
  );
}

// --- stipend, haggling, delayed import ---
/** What is left for optional spending after the next loan instalment and the upkeep. */
const looseCredits = (b: BotSession): number => spendableCredits(b) - w.repaymentReserve(b, true) - w.upkeepGap(b);

const plans = (b: BotSession): boolean => b.profile.horizon > 1;

/** The cheapest stipend that keeps the streak of the prosperity objective alive, if it can be kept up. */
export function stipendTier(b: BotSession): string | null {
  const task = 'task_colony_prosperity';
  if (!w.preparesFor(b, task) || !w.activeObjective(b, task)) return null;
  const gap = (config.game.trust.bands.find((x) => x.key === 'content')?.min ?? 0) - nextTrust(b.state);
  if (gap <= 0) return null;
  const events: Partial<Record<string, number>> = config.game.trust.events;
  const tier = Object.entries(config.game.stipend.tiers)
    .sort(w.by(([, t]) => [t.cost]))
    .find(([, t]) => (events[t.event_key] ?? 0) >= gap);
  if (!tier) return null;
  const goal = b.state.run.objectives.find((o) => o.taskKey === task);
  const sols = Math.min(b.profile.horizon, (goal?.target ?? 0) - (goal?.streak ?? 0));
  return looseCredits(b) >= tier[1].cost * Math.max(1, sols) ? tier[0] : null;
}

/** The line goes to the colonists when that lifts them to content and the Credits last without the relay fee. */
export function homeChannelWanted(b: BotSession): true | null {
  if (!plans(b)) return null;
  const opened = act(b.state, { type: 'openHomeChannel' });
  if (!opened.ok) return null;
  const { home_channel: channel, homesickness, bands } = config.game.trust;
  const content = bands.find((x) => x.key === 'content')?.min ?? 0;
  if (nextTrust(b.state) >= content || nextTrust(opened.state) - homesickness.points < content) return null;
  const shortfall = Math.max(0, -creditsNet(opened.state));
  return looseCredits(b) >= shortfall * channel.sols ? true : null;
}

/** Yes as long as it does not cost a band compared to a no; never while the task for content colonists is open. */
export function requestAnswer(b: BotSession): { accept: boolean } | null {
  const [yes, no] = [true, false].map((accept) => act(b.state, { type: 'answerRequest', accept }));
  if (!yes?.ok || !no?.ok) return null;
  if (!plans(b)) return { accept: true };
  if (w.activeObjective(b, 'task_colony_prosperity')) return { accept: false };
  const band = (state: BotSession['state']) => config.game.trust.bands.filter((x) => nextTrust(state) >= x.min).length;
  return { accept: band(yes.state) === band(no.state) };
}

/** Haggling closes the offer when it fails, so it only pays for offers that are hardly worth taking. */
export async function haggle(b: BotSession) {
  if (!plans(b) || consulRank(b.state) < 1 || w.ap(b) < config.game.bar.ap_cost_negotiate) return null;
  const offer = await barOffer(b);
  if (!offer || offer.negotiated || fixedPrice(offer)) return null;
  const prices: Partial<Record<number, number>> = { 1: 1, ...config.game.bar.base_prices };
  const paid = offer.giveAmount * (prices[offer.giveResourceId] ?? 0);
  const gain = (negotiated: boolean) =>
    getAmount(b.state, { ...offer, negotiated }) * (prices[offer.getResourceId] ?? 0) - paid;
  return (negotiateChance(b.state) / 100) * gain(true) > gain(false) ? offer : null;
}

/** Food takes some Sols to arrive: ordered as soon as the stock will not last that long. */
export function delayedImport(b: BotSession): { resource_id: number; amount: number } | null {
  if (!plans(b) || !w.uplinkStanding(b)) return null;
  const sols = importDelay(b.state) + 1;
  const { harvest, need } = organicsBalance(b.state);
  const ordered = b.state.nexusImports.filter((i) => i.resourceId === 5).reduce((sum, i) => sum + i.amount, 0);
  if (w.organics(b) + ordered >= sols * (need - harvest)) return null;
  const missing = (sols + b.profile.horizon) * (need - harvest) - w.organics(b) - ordered;
  const affordable = Math.floor(looseCredits(b) / unitPrice(b.state, 5));
  const amount = Math.min(missing, affordable);
  return amount >= need - harvest ? { resource_id: 5, amount } : null;
}

// --- advisors, merchant, nexus --------------------------------------------

function nextHire(b: BotSession): number | null {
  if (b.state.advisors.length >= config.game.advisor.max_slots) return null;
  const hired = b.state.advisors.map((a) => a.personellId);
  const money = spendableCredits(b);
  const path: Partial<Record<number, number>> = { 36: 31, 89: HANGAR, 92: BAR };
  for (const id of HIRE_ORDER) {
    if (hired.includes(id)) continue;
    const building = path[id];
    if (
      building !== undefined &&
      !b.state.buildings.some((r) => r.buildingId === building && r.level > 0 && r.tileX !== null)
    )
      continue;
    const cost = Object.values(config.advisors).find((a) => a.id === id)?.credits ?? Infinity;
    if (money >= cost) return id;
  }
  return null;
}

function promoteCandidate(b: BotSession): number | null {
  const thresholds: Partial<Record<string, number>> = config.game.advisor.rank_thresholds;
  const costs: Partial<Record<string, number>> = config.game.advisor.promotion_costs;
  const money = spendableCredits(b);
  const cost = (rank: number) => costs[String(rank + 1)] ?? Infinity;
  const eligible = b.state.advisors.filter((a) => {
    const threshold = thresholds[String(a.rank)];
    return a.rank < 3 && threshold !== undefined && a.activeTicks >= threshold && money >= cost(a.rank);
  });
  return eligible.sort((x, y) => cost(x.rank) - cost(y.rank))[0]?.personellId ?? null;
}

function repaymentCandidate(b: BotSession): boolean | null {
  const open = w.repaymentOrder(b);
  if (!open?.ready || !w.uplinkStanding(b) || open.credits < open.due) return null;
  if (w.preparesFor(b, 'task_nexus_repayment')) {
    let keep = w.upkeepGap(b);
    const shortfall = w.deliveryReserve(b, 'compounds') - w.compounds(b);
    if (shortfall > 0) keep += w.importCost(b, shortfall);
    if (keep > open.credits - open.due) return null;
  }
  return true;
}

function deliveryCandidate(b: BotSession): boolean | null {
  const open = w.deliveryOrder(b);
  if (!open?.ready || !w.uplinkStanding(b) || Object.values(open.goods).some((g) => g.have < g.need)) return null;
  if (w.preparesFor(b, 'task_nexus_delivery')) {
    const food = organicsBalance(b.state);
    if (2 * food.need > open.goods.organics.have - open.goods.organics.need + 2 * food.harvest) return null;
  }
  return true;
}

function deliveryImport(b: BotSession): number | null {
  const shortfall = w.deliveryReserve(b, 'compounds') - w.compounds(b);
  if (shortfall <= 0 || !w.uplinkStanding(b)) return null;
  return spendableCredits(b) - w.importCost(b, shortfall) >= w.upkeepGap(b) ? shortfall : null;
}

function merchantItem(b: BotSession): number | null {
  const now = w.tick(b);
  let items = b.state.merchant.visits
    .filter((v) => v.tickStart <= now && v.tickEnd >= now)
    .flatMap((v) => v.items.map((item, i) => ({ ...item, id: v.tickStart * 10 + i })));
  let money = spendableCredits(b) - promotionReserve(b);
  const trade = w.activeObjective(b, 'task_trade_volume');
  const due = w.repaymentReserve(b, true);
  if (due > 0) {
    items = w.activeObjective(b, 'task_colony_prosperity') ? items.filter((i) => i.type === 'trust_boost') : [];
    money -= due;
  } else if (!trade) {
    money -= Math.max(0, -w.creditsFlowNet(b)) * (b.profile.horizon - 1);
  }
  const affordable = items.filter((i) => !i.sold && i.cost <= money);
  if (trade && w.preparesFor(b, 'task_trade_volume')) affordable.sort(w.by((i) => [i.cost, i.id]));
  return affordable[0]?.id ?? null;
}

// --- knowledge buildings --------------------------------------------------

/** The buildings that cost compounds, in the order each play style wants them. */
const COMPOUND_PLANS: Record<Compounds, number[][]> = {
  crisis: [w.KNOWLEDGE_BUILDINGS],
  late: [w.KNOWLEDGE_BUILDINGS],
  trade: [[TRADING_POST], w.KNOWLEDGE_BUILDINGS],
  trust: [w.PURE_TRUST_BUILDINGS, w.KNOWLEDGE_BUILDINGS],
  none: [],
};

/** What the player saves compounds for now: the open buildings of the first unfinished step of the plan. */
const unplacedKnowledgeBuildings = (b: BotSession): number[] =>
  COMPOUND_PLANS[b.profile.compounds].map((ids) => ids.filter((id) => !w.isPlaced(b, id))).find((x) => x.length > 0) ??
  [];

const waitsForFocusBuildings = (b: BotSession): boolean =>
  b.profile.compounds === 'late' && cheapestPendingPathCost(b) !== null;

/** Hospital and security hub soften a crisis (owner 2026-12-30), so a planning player keeps compounds for them. */
const savesCompounds = (b: BotSession): boolean =>
  plans(b) && w.runPhase(b) >= 2 && unplacedKnowledgeBuildings(b).length > 0;

function spendsKnowledgeCompounds(b: BotSession, id: number): boolean {
  const kept = w.deliveryReserve(b, 'compounds');
  const needs = placementCost(id).compounds;
  if (needs === 0) return false;
  if (kept > 0 && w.compounds(b) - needs < kept) return true;
  if (b.profile.compounds === 'none' || waitsForFocusBuildings(b)) return true;
  const open = unplacedKnowledgeBuildings(b);
  const secondary = b.profile.compounds === 'crisis' ? w.PURE_TRUST_BUILDINGS.includes(id) : !open.includes(id);
  if (!secondary || w.runPhase(b) < 2) return false;
  const reserved = Math.max(0, ...open.map((x) => placementCost(x).compounds));
  return reserved > 0 && w.compounds(b) - needs < reserved;
}

/** The compounds for a knowledge building are there, only its staff is missing. */
export function waitsForStaff(b: BotSession): boolean {
  if (!plans(b) || w.runPhase(b) < 2 || waitsForFocusBuildings(b)) return false;
  const paid = unplacedKnowledgeBuildings(b).filter((id) => w.canPay(b, id));
  return paid.length > 0 && paid.every((id) => buildingById(id).supplyCost > w.supplyFree(b));
}

/** Open sites are finished first, so that a tile stays free for the building that needs the staff. */
export const needsHousing = (b: BotSession): boolean =>
  w.runPhase(b) >= 2 &&
  (w.supplyFree(b) <= COLONISTS_EXHAUSTED_BELOW || (waitsForStaff(b) && w.rows(b, HOUSING).every((r) => r.level > 0)));

const openKnowledgeSites = (b: BotSession) =>
  b.remember('knowledge_sites', async () => {
    if (w.runPhase(b) < 2 || waitsForFocusBuildings(b) || unplacedKnowledgeBuildings(b).length === 0) return [];
    const tile = w.freeZoneTile(b);
    if (!tile) return [];
    const menu = new Map((await availableBuildings(b)).filter((x) => !x.locked).map((x) => [x.building_id, x]));
    const ccReserve = regolithReserve(b, false);
    return unplacedKnowledgeBuildings(b).flatMap((id) => {
      const building = menu.get(id);
      const cost = placementCost(id);
      if (
        !building ||
        cost.regolith > w.regolith(b) ||
        !fitsAbove(b, ccReserve, cost.regolith) ||
        building.supply_cost > w.supplyFree(b) ||
        outgrowsOwnHarvest(b, id, building.supply_cost)
      )
        return [];
      const free = Math.max(0, w.compounds(b) - w.deliveryReserve(b, 'compounds'));
      return [{ buildingId: id, tile, shortfall: Math.max(0, cost.compounds - free) }];
    });
  });

const knowledgePlacement = async (b: BotSession) =>
  (await openKnowledgeSites(b)).find((s) => s.shortfall === 0 && w.canPay(b, s.buildingId)) ?? null;

async function compoundsImport(b: BotSession): Promise<number | null> {
  // Compounds at hand are used at once; buying them waits until the focus buildings stand.
  if (cheapestPendingPathCost(b) !== null) return null;
  const sites = (await openKnowledgeSites(b)).filter((s) => s.shortfall > 0);
  if (sites.length === 0 || !w.uplinkStanding(b)) return null;
  const site = sites.find(
    (s) => spendableCredits(b) - w.repaymentReserve(b) - w.importCost(b, s.shortfall) >= COMPOUNDS_IMPORT_CREDIT_FLOOR,
  );
  return site?.shortfall ?? null;
}

// --- hangar ---------------------------------------------------------------

function wornShip(b: BotSession): w.Ship | null {
  const worn = config.game.ship_repair.max_status_points - config.game.ship_repair.sp_per_click;
  return (
    b.state.ships
      .filter(
        (s) =>
          s.state === 'docked' &&
          s.bay !== null &&
          w.hangarLevel(b) >= Math.max(w.shipLevel(s.shipId), s.bay, 1) &&
          s.statusPoints <= worn,
      )
      .sort(w.by((s) => [s.bay ?? 0]))[0] ?? null
  );
}

/** With one salvage's provisions gone, stock and harvest still cover the next meal. */
function salvageFed(b: BotSession): boolean {
  const { harvest, need } = organicsBalance(b.state);
  const left = w.organics(b) - config.game.finds.organika;
  return left >= 0 && left + harvest >= need;
}

export function findFlight(b: BotSession) {
  if (!salvageFed(b)) return null;
  const flights = w.scannedFinds(b).flatMap(({ tile, type, action }) => {
    if (action.action !== 'flight') return [];
    if (w.ap(b) < action.costs.ap_cost) return [];
    return [{ rg: action.yield.total, crate: type === 'find_crate', bay: action.bay, q: tile.q, r: tile.r }];
  });
  // Compounds are the scarcest good, so the crates of the supply drop come first.
  return flights.sort((x, y) => Number(y.crate) - Number(x.crate) || y.rg - x.rg)[0] ?? null;
}

type Target = { q: number; r: number } | { research_id: number } | null;

/** null when the mission needs no target, undefined when there is none to be had. */
function missionTarget(b: BotSession, key: string, mission: Mission): Target | undefined {
  const type = mission.target_type ?? mission.requires?.target ?? null;
  if (type === null) return null;
  if (type === 'knowledge') {
    const first = w.researchable(b).eligible[0];
    return first ? { research_id: first.id } : undefined;
  }
  return undefined;
}

const gateMet = (b: BotSession, mission: Mission): boolean =>
  Object.entries(mission.requires?.knowledge ?? {}).every(([key, need]) => w.knowledgeByKey(b, key) >= need);

function provisionsFor(b: BotSession, mission: Mission): number {
  const [gate] = Object.entries(mission.requires?.knowledge ?? {});
  let perSol = config.missions.organika_per_sol;
  if (gate) {
    const above = Math.max(0, w.knowledgeByKey(b, gate[0]) - gate[1]);
    perSol = Math.max(
      config.missions.organika_floor_per_sol,
      perSol - config.missions.organika_scaling_per_level * above,
    );
  }
  return (mission.sol_distance ?? 0) * perSol + (mission.extra_cost?.organics ?? 0);
}

function effectiveMissionAp(b: BotSession, distance: number): number {
  const base = w.missionApBase(distance);
  const rule = config.knowledge.cartography.mission_ap_reduction;
  const applies = distance >= rule.min_distance && w.knowledge(b, 'cartography') >= rule.from_level;
  return Math.max(Math.min(base, config.game.action_min_cost_ap), base - (applies ? rule.ap : 0));
}

interface Flight {
  ship: w.Ship;
  mission_key: string;
  difficulty: string;
  target: Target;
}

function firstFlyable(b: BotSession, missions: [string, string][]): Flight | null {
  const ships = w.dockedShips(b);
  if (ships.length === 0) return null;
  for (const [key, difficulty] of missions) {
    const mission = catalog[key];
    if (!mission || !gateMet(b, mission)) continue;
    const target = missionTarget(b, key, mission);
    if (target === undefined) continue;
    const distance = mission.sol_distance ?? 0;
    if (w.ap(b) < effectiveMissionAp(b, distance) || w.organics(b) < provisionsFor(b, mission)) continue;
    const ids = mission.ships.map((s) => (config.ships as Record<string, { id: number }>)[s]?.id);
    const ship = ships.find((s) => ids.includes(s.shipId) && w.readyFor(s, distance));
    if (ship) return { ship, mission_key: key, difficulty, target };
  }
  return null;
}

const byDistance = (): [string, Mission][] =>
  Object.entries(catalog)
    .filter(([, m]) => m.sol_distance !== undefined)
    .sort(([, x], [, y]) => (x.sol_distance ?? 0) - (y.sol_distance ?? 0));

function expeditionMission(b: BotSession): Flight | null {
  const { order } = config.game.missions.difficulty;
  const min = String(taskParams('task_expedition_coverage')['min_difficulty']);
  const counted = order.slice(order.indexOf(min));
  return firstFlyable(
    b,
    byDistance().flatMap(([key, m]): [string, string][] => {
      const difficulty = counted.find((d) => m.difficulties.includes(d));
      return difficulty ? [[key, difficulty]] : [];
    }),
  );
}

function newMissionKind(b: BotSession): Flight | null {
  const done = b.state.missions
    .filter((m) => m.state === 'active' || (m.state === 'completed' && m.succeeded === true))
    .map((m) => m.key);
  return firstFlyable(
    b,
    byDistance()
      .filter(([key]) => !done.includes(key))
      .map(([key, m]) => [key, m.difficulties[0] ?? 'easy']),
  );
}

function compoundsMission(b: BotSession): w.Ship | null {
  const mission = catalog['mission_salvage_sweep'];
  if (!mission || w.ap(b) < w.missionApBase(4)) return null;
  if (w.knowledge(b, 'construction') < 1 || w.organics(b) < provisionsFor(b, mission)) return null;
  const ids: number[] = [config.ships.freighter.id, config.ships.corvette.id];
  return w.dockedShips(b).find((s) => ids.includes(s.shipId) && w.readyFor(s, mission.sol_distance ?? 4)) ?? null;
}

function creditMission(b: BotSession): Flight | null {
  if (w.runPhase(b) < 2) return null;
  let missions = CREDIT_MISSIONS;
  if (w.compounds(b) < COMPOUNDS_SCARCE_BELOW && compoundsMission(b)) {
    missions = missions.filter(([key]) => !catalog[key]?.ships.includes('freighter'));
  }
  return firstFlyable(b, missions);
}

function reconShip(b: BotSession): w.Ship | null {
  if (w.ap(b) < w.missionApBase(1)) return null;
  const distance = catalog['mission_recon_flight']?.sol_distance ?? 1;
  return w.dockedShips(b).find((s) => s.shipId === config.ships.drone.id && w.readyFor(s, distance)) ?? null;
}

export function hasFreeBayFor(b: BotSession, classLevel: number): boolean {
  const hall = w.hangarLevel(b);
  if (hall < classLevel) return false;
  return b.state.ships.filter((s) => s.bay !== null && s.bay >= 1 && s.bay <= hall).length < hall;
}

function wantsCorvette(b: BotSession): boolean {
  return (
    b.profile.horizon > 1 &&
    w.hangarLevel(b) >= w.shipLevel(config.ships.corvette.id) &&
    ['task_expedition_coverage', 'task_mission_variety'].some(
      (key) => w.preparesFor(b, key) && w.activeObjective(b, key),
    ) &&
    !b.state.ships.some((s) => s.shipId === config.ships.corvette.id)
  );
}

export function shipToRequest(b: BotSession): number | null {
  const money = w.credits(b);
  const { drone, freighter, corvette } = config.ships;
  if (b.state.ships.length === 0)
    return hasFreeBayFor(b, 1) && money >= nexusPrice(b.state, drone.nexus_cost) ? drone.id : null;
  if (b.state.advisors.length < 3) return null;
  if (wantsCorvette(b)) {
    if (money >= nexusPrice(b.state, corvette.nexus_cost) && hasFreeBayFor(b, 3)) return corvette.id;
    if (b.state.ships.some((s) => s.shipId === freighter.id)) return null;
  }
  if (money >= nexusPrice(b.state, freighter.nexus_cost) && hasFreeBayFor(b, 2)) return freighter.id;
  if (b.state.ships.filter((s) => s.shipId === drone.id).length >= 2) return null;
  return money >= nexusPrice(b.state, drone.nexus_cost) && hasFreeBayFor(b, 1) ? drone.id : null;
}

// --- tiles ----------------------------------------------------------------

function harvesterOnGoodTile(b: BotSession): boolean {
  const harvester = w.harvesterRow(b);
  if (!harvester || harvester.tileX === null || harvester.tileY === null) return false;
  const tile = w.tileAt(b, harvester.tileX, harvester.tileY);
  return w.regolithTile(tile) && (tile.resourceAmount ?? 0) > 50;
}

const freeRegolithTile = (b: BotSession): Tile | null =>
  b.state.tiles
    .filter((t) => t.isExplored && w.regolithTile(t) && (t.resourceAmount ?? 0) > 0 && !w.occupied(b, t))
    .sort(
      w.by((t) => [
        // The first Regolith has to come soon, the later one has to last.
        phase1BuildingsOpen(b) ? hexesAway(w.harvesterRow(b), t) : 0,
        -(t.resourceAmount ?? 0),
        t.q,
        t.r,
      ]),
    )[0] ?? null;

function hexesAway(harvester: w.Row | undefined, tile: Tile): number {
  const dx = tile.q - (harvester?.tileX ?? 0);
  const dy = tile.r - (harvester?.tileY ?? 0);
  return (Math.abs(dx) + Math.abs(dy) + Math.abs(dx + dy)) / 2;
}

function harvesterTarget(b: BotSession): Tile | null {
  const harvester = w.harvesterRow(b);
  if (!harvester || harvesterOnGoodTile(b)) return null;
  const tile = freeRegolithTile(b);
  if (!tile) return null;
  const distance = hexesAway(harvester, tile);
  const cost = Math.max(1, Math.ceil(distance * config.game.harvester.relocate_ap_per_hex));
  return w.ap(b) < cost ? null : tile;
}

function exploreCost(b: BotSession, ring: number): number {
  const free =
    w.knowledge(b, 'cartography') >= config.knowledge.cartography.free_explore_from_level &&
    dailySpent(b.state, 'free:explore') === 0;
  const perRing: Partial<Record<string, number>> = config.game.colony.explore_cost_per_ring;
  return free ? 0 : (perRing[String(ring)] ?? config.game.colony.explore_cost_default);
}

/** Until the mandatory buildings stand, looking around waits for the AP they leave over. */
const lookAroundWaits = (b: BotSession): boolean =>
  phase1BuildingsOpen(b) && (harvesterOnGoodTile(b) || freeRegolithTile(b) !== null);

export function exploreCandidate(b: BotSession): Tile | null {
  const onlyWhenNeeded = b.profile.exploreOnlyWhenNeeded;
  if (onlyWhenNeeded && (harvesterOnGoodTile(b) || freeRegolithTile(b))) return null;
  // A player leaves the edge of the map alone until the known deposits run out.
  const needed = !harvesterOnGoodTile(b) && !freeRegolithTile(b);
  const tile = b.state.tiles
    .filter((t) => !t.isExplored && (needed || !t.isScenery))
    .sort(w.by((t) => [onlyWhenNeeded ? 0 : t.isColonyZone ? 0 : 1, t.ring, t.q, t.r]))[0];
  return !tile || w.ap(b) < exploreCost(b, tile.ring) ? null : tile;
}

function deepScanCandidate(b: BotSession, wanted: (t: Tile) => boolean = () => true): Tile | null {
  const free =
    workingLevel(b.state, UPLINK_STATION) >= config.game.finds.free_scan_uplink_level &&
    dailySpent(b.state, 'free_scan') === 0;
  if (w.ap(b) < (free ? 0 : config.game.finds.scan_ap)) return null;
  return w.tilesByRing(b).find((t) => t.isExplored && t.eventType !== null && !t.isDeepScanned && wanted(t)) ?? null;
}

/** The Nexus announced these signals and what they hold, so a planning player does not leave them for spare AP. */
const isCrate = (tile: Tile | null): boolean => tile?.eventType === 'find_crate';
const crateFind = (b: BotSession): Tile | null => {
  const tile = plans(b) ? investFind(b) : null;
  return isCrate(tile) ? tile : null;
};
const crateFlight = (b: BotSession) => {
  const found = plans(b) ? findFlight(b) : null;
  return found?.crate ? found : null;
};

export function investFind(b: BotSession): Tile | null {
  if (!salvageFed(b)) return null;
  const best = w
    .scannedFinds(b)
    .filter((f) => f.action.action === 'self_salvage' && f.def.ap <= w.ap(b))
    .sort(
      (x, y) =>
        Number(y.type === 'find_crate') - Number(x.type === 'find_crate') ||
        y.def.load / y.def.ap - x.def.load / x.def.ap,
    )[0];
  return best?.tile ?? null;
}

// --- building work --------------------------------------------------------

export const pathBuildingOrder = (opening: string): number[] =>
  opening === 'hangar' ? [44, 31, 52] : opening === 'cantina' ? [52, 31, 44] : [31, 44, 52];

function orderPlacementCandidates(
  buildings: Building[],
  placed: Map<number, number>,
  opening: string,
  colonistsExhausted: boolean,
): Building[] {
  const count = (id: number) => placed.get(id) ?? 0;
  const paths = pathBuildingOrder(opening);
  let list = buildings.filter((x) => !x.locked);
  if (!colonistsExhausted) list = list.filter((x) => x.building_id !== HOUSING || count(HOUSING) < 2);
  if (opening !== 'auto' && !paths.some((id) => count(id) > 0)) {
    list = list.filter((x) => !paths.includes(x.building_id) || x.building_id === paths[0]);
  }
  const next = paths.find((id) => count(id) === 0);
  const priority = (id: number): number => {
    if (id === BIO_FACILITY && count(id) === 0) return 0;
    if (paths.includes(id) && count(id) === 0) return id === next ? 1 : 2;
    if (id === UPLINK_STATION && count(id) === 0) return 2;
    if (w.KNOWLEDGE_BUILDINGS.includes(id)) return 3;
    return w.PURE_TRUST_BUILDINGS.includes(id) ? 4 : 5;
  };
  return list.sort(w.by((x) => [priority(x.building_id), count(x.building_id)]));
}

const placeCandidate = (b: BotSession) =>
  b.remember('place_candidate', async () => {
    const counts = new Map<number, number>();
    for (const row of b.state.buildings) {
      if (row.tileX !== null) counts.set(row.buildingId, (counts.get(row.buildingId) ?? 0) + 1);
    }
    const free = w.supplyFree(b);
    const paths = pathBuildingOrder(b.profile.opening);
    const list = orderPlacementCandidates(await availableBuildings(b), counts, b.profile.opening, needsHousing(b));
    const pending = b.state.advisors.length < 3 ? cheapestPendingPathCost(b) : null;
    const buffered = pending !== null && w.regolith(b) < pending;
    const ccReserve = regolithReserve(b);
    for (const building of list) {
      const id = building.building_id;
      if (!phase1AllowsPlacement(b, id) || (buffered && !paths.includes(id))) continue;
      // The utility goal's own placement only keeps the legacy reserves, not its own hold.
      const reserve = id === b.holdExemptBuildingId ? regolithReserve(b, false) : ccReserve;
      if (!fitsAbove(b, reserve, placementCost(id).regolith) || spendsKnowledgeCompounds(b, id)) continue;
      if (!w.canPay(b, id) || building.supply_cost > free || outgrowsOwnHarvest(b, id, building.supply_cost)) continue;
      const tile = w.freeZoneTile(b);
      return tile ? { building, tile } : null;
    }
    return null;
  });

export async function trustBuilding(b: BotSession) {
  const trust = [...w.KNOWLEDGE_BUILDINGS, ...w.PURE_TRUST_BUILDINGS];
  const list = (await availableBuildings(b)).sort(w.by((x) => [w.KNOWLEDGE_BUILDINGS.includes(x.building_id) ? 0 : 1]));
  const ccReserve = regolithReserve(b);
  for (const building of list) {
    const id = building.building_id;
    if (!trust.includes(id) || w.isPlaced(b, id) || spendsKnowledgeCompounds(b, id)) continue;
    if (!fitsAbove(b, ccReserve, placementCost(id).regolith) || !w.canPay(b, id)) continue;
    if (building.supply_cost > w.supplyFree(b) || outgrowsOwnHarvest(b, id, building.supply_cost)) continue;
    const tile = w.freeZoneTile(b);
    return tile ? { building, tile } : null;
  }
  return null;
}

function agrardomTile(b: BotSession): Tile | null {
  if (w.agrardomPlaced(b) || w.ap(b) < 1 || !w.canPay(b, BIO_FACILITY)) return null;
  const supply = buildingById(BIO_FACILITY).supplyCost;
  return supply > 0 && w.supplyFree(b) < supply ? null : w.freeZoneTile(b);
}

function projectedOrganics(b: BotSession, level: number): number {
  const curve: Record<string, number> = config.game.production_curve['41']['5'];
  return Math.round(curveYield(curve, level) * staffingShare(b.state));
}

function feedColony(b: BotSession): w.Row | null {
  const row = w.rows(b, BIO_FACILITY).find((r) => r.tileX !== null);
  if (!row || w.apCapped(b, row.buildingId, row.instanceId)) return null;
  if (row.level === 0) return row;
  if (w.maxLevelReached(row)) return null;
  const sols = b.profile.horizon;
  if (w.organics(b) + sols * projectedOrganics(b, row.level) >= sols * foodNeed(b.state)) return null;
  if (w.supplyFree(b) < buildingById(row.buildingId).supplyCost || w.regolith(b) < w.regolithDue(row)) return null;
  return row;
}

const housingUpgrade = (b: BotSession): w.Row | null =>
  w
    .rows(b, HOUSING)
    .filter((r) => r.tileX !== null && !w.maxLevelReached(r))
    .sort(w.by((r) => [r.level, r.instanceId]))[0] ?? null;

function costToLevel2(b: BotSession, row: w.Row, free: number, housingAvailable: boolean, housingAp: number): number[] {
  const apTo = (level: number) => w.levelupAp(b, levelupAp(row.buildingId, level));
  let regolith = w.regolithDue(row);
  let ap = Math.max(0, apTo(row.level + 1) - row.apSpent);
  if (row.level === 0) {
    regolith += levelupRegolith(row.buildingId, 2);
    ap += apTo(2);
  }
  const deficit = w.supplyGated(row) ? buildingById(row.buildingId).supplyCost - free : 0;
  if (deficit > 0) {
    if (!housingAvailable) return [1, regolith, ap];
    const levels = Math.ceil(deficit / Math.max(1, config.buildings.housingComplex.supply_cap));
    regolith += levels * levelupRegolith(HOUSING, 2);
    ap += levels * housingAp;
  }
  return [0, regolith, ap];
}

/** Placed buildings apart from command center and harvester. */
export const workRows = (b: BotSession): w.Row[] =>
  b.state.buildings
    .filter((r) => r.buildingId !== COMMAND_CENTER && r.buildingId !== HARVESTER && r.tileX !== null)
    .sort(w.by((r) => [r.buildingId, r.instanceId]));

function productionInvest(b: BotSession): w.Row | null {
  let buffered = false;
  if (b.state.advisors.length < 3) {
    const needed = cheapestPendingPathCost(b);
    buffered = needed !== null && w.regolith(b) < needed;
  }
  let rows = workRows(b)
    .filter((r) => r.level < 2 && !w.maxLevelReached(r))
    .sort(w.by((r) => [-r.level, r.buildingId, r.instanceId]));
  if (buffered) rows = rows.filter((r) => w.regolithDue(r) === 0);
  const ccReserve = regolithReserve(b);
  rows = rows.filter(
    (r) =>
      fitsAbove(b, ccReserve, w.regolithDue(r)) &&
      !w.ccGated(b, r) &&
      !outgrowsOwnHarvest(b, r.buildingId, w.levelupWorkplaces(r)) &&
      !w.apCapped(b, r.buildingId, r.instanceId),
  );
  const free = w.supplyFree(b);
  const blocked = (r: w.Row) =>
    !reservesFirstLevel(r) && w.supplyGated(r) && free < buildingById(r.buildingId).supplyCost;

  let housing = housingUpgrade(b);
  const housingAp = w.levelupAp(b, levelupAp(HOUSING, (housing?.level ?? 0) + 1));
  const cost = new Map(rows.map((r) => [r, costToLevel2(b, r, free, housing !== null, housingAp)]));
  const pathFirst = (r: w.Row) => (w.PATH_IDS.includes(r.buildingId) && r.level === 0 ? 0 : 1);
  rows.sort((x, y) => pathFirst(x) - pathFirst(y) || w.order(cost.get(x) ?? [], cost.get(y) ?? []));

  if (housing && w.apCapped(b, housing.buildingId, housing.instanceId)) housing = null;
  const [first] = rows;
  if (
    first &&
    blocked(first) &&
    housing &&
    (!buffered || w.regolithDue(housing) === 0) &&
    fitsAbove(b, ccReserve, w.regolithDue(housing))
  )
    return housing;
  return rows.find((r) => !blocked(r)) ?? null;
}

function engineeringLevelup(b: BotSession): w.Row | null {
  const free = w.supplyFree(b);
  const ccReserve = regolithReserve(b);
  return (
    workRows(b)
      .filter((r) => r.level >= 1 && !w.maxLevelReached(r))
      .filter(
        (r) =>
          !(w.supplyGated(r) && free < buildingById(r.buildingId).supplyCost) &&
          !outgrowsOwnHarvest(b, r.buildingId, w.levelupWorkplaces(r)) &&
          !w.ccGated(b, r) &&
          !w.apCapped(b, r.buildingId, r.instanceId) &&
          w.regolithDue(r) <= w.regolith(b) &&
          fitsAbove(b, ccReserve, w.regolithDue(r)),
      )
      .sort(w.by((r) => [r.apSpent > 0 ? 0 : 1, r.level, w.regolithDue(r), r.buildingId]))[0] ?? null
  );
}

// --- cantina --------------------------------------------------------------

const relationship = (b: BotSession, slug: string): number =>
  b.state.cantina.relationships.find((r) => r.character === slug)?.level ?? 0;

/** What a conversation with this figure offers today (PathDepthService::conversation). */
function conversationOptions(b: BotSession, slug: string) {
  const rules = config.path_depth;
  const row = b.state.cantina.relationships.find((r) => r.character === slug);
  const at = row?.level ?? 0;
  const needed: Partial<Record<string, number>> = rules.levelup_ap.character;
  const toNext = Math.max(0, (at >= rules.max_level ? 0 : (needed[String(at + 1)] ?? 0)) - (row?.apSpent ?? 0));
  if (toNext <= 0) return [];
  const spent = dailySpent(b.state, `conversation:${slug}`);
  const remaining = Math.max(0, rules.conversation_ap_cap_per_sol.base - spent);
  const levels: Partial<Record<string, number>> = rules.conversation_option_cantina_level;
  return Object.entries(rules.conversation_options).map(([key, cost]) => ({
    ap: cost,
    usable:
      w.barLevel(b) >= (levels[key] ?? 1) && spent === 0 && remaining >= cost && cost <= toNext && cost <= w.ap(b),
  }));
}

export function cantinaCircle(b: BotSession) {
  // Like every other card: talking for it is a plan, small talk happens in conversationCandidate.
  if (!w.activeObjective(b, 'task_cantina_circle') || !w.preparesFor(b, 'task_cantina_circle')) return null;
  if (w.barLevel(b) < 1 || w.ap(b) < 1) return null;
  const cap = Number(taskParams('task_cantina_circle')['level'] ?? 4);
  const figures = presentCharacters(b.state).filter((slug) => relationship(b, slug) < cap);
  figures.sort(w.by((s) => [-relationship(b, s), s]));
  for (const slug of figures) {
    const usable = conversationOptions(b, slug).filter((o) => o.usable);
    if (usable.length > 0) return { slug, ap: Math.max(...usable.map((o) => o.ap)) };
  }
  return null;
}

/** The story figure that can be asked today: a guest who does not know the colony yet needs a first talk. */
export async function storyGuest(b: BotSession): Promise<{ slug: string; talkFirst: boolean } | null> {
  const slug = storyFigure(b.state);
  const { story } = b.state.cantina;
  if (w.barLevel(b) < 1 || slug === null || story.asked?.tick === w.tick(b) || story.helped.includes(slug)) return null;
  if (!(await w.inCast(b, `story_${slug}`))) return null;
  if (relationship(b, slug) >= config.game.bar.story_encounter.help.min_level) return { slug, talkFirst: false };
  return conversationOptions(b, slug).some((o) => o.usable) ? { slug, talkFirst: true } : null;
}

async function conversationCandidate(b: BotSession) {
  if (w.barLevel(b) < 1 || w.ap(b) < 1) return null;
  const figures = presentCharacters(b.state);
  await b.persist();
  figures.sort(w.by((s) => [s === 'bartender' ? 0 : 1, relationship(b, s), s]));
  for (const slug of figures) {
    const option = conversationOptions(b, slug)
      .sort((x, y) => x.ap - y.ap)
      .find((o) => o.usable);
    if (option) return { slug, ap: option.ap };
  }
  return null;
}

/** Lowest-level knowledge the server accepts a bonus for, lowest id on ties. */
function bonusKnowledgeId(b: BotSession, among?: number[]): number | null {
  const at = (id: number) => b.state.knowledge.find((k) => k.researchId === id)?.level ?? 0;
  return (
    w
      .knowledgeIds()
      .filter((id) => (!among || among.includes(id)) && knowledgeBlocker(b.state, id) === null)
      .sort(w.by((id) => [at(id), id]))[0] ?? null
  );
}

function bartenderAdvice(b: BotSession): number | null {
  const every: Partial<Record<string, number>> = config.game.bartender.advice_every_sols_by_relationship_level;
  const sols = every[String(relationship(b, 'bartender'))];
  if (w.barLevel(b) < 1 || sols === undefined || config.game.bartender.ap_bonus <= 0) return null;
  const last = b.state.cantina.bartender.lastTick;
  if (last !== null && last + Math.max(1, sols) > w.tick(b)) return null;
  return bonusKnowledgeId(b);
}

async function seated<T>(b: BotSession, list: T[], key: (item: T) => string): Promise<T[]> {
  const out: T[] = [];
  for (const item of list) if (await w.inCast(b, key(item))) out.push(item);
  return out;
}

const balance = (b: BotSession, resourceId: number): number =>
  ({ 1: w.credits(b), 3: w.regolith(b), 4: w.compounds(b), 5: w.organics(b) })[resourceId] ?? 0;

/** Open offers this player would take, the best first; who is in the bar today is not checked. */
export function mayTrade(b: BotSession) {
  const onlyIncome = creditReserveGuardBlocks(b);
  const ccReserve = regolithReserve(b);
  const surplus = w.regolith(b) - ccReserve;
  const saves = savesCompounds(b);
  return b.state.cantina.offers
    .filter(
      (o) =>
        o.expiresTick > w.tick(b) &&
        !o.accepted &&
        (o.negotiated || w.ap(b) >= config.game.bar.ap_cost_accept) &&
        (!onlyIncome || o.getResourceId === 1) &&
        !(saves && o.giveResourceId === 4) &&
        (ccReserve <= 0 || o.giveResourceId !== 3 || o.giveAmount <= surplus),
    )
    .sort(w.by((o) => [saves && o.getResourceId === 4 ? 0 : 1, o.getResourceId === 1 ? 0 : 1]));
}

async function barOffer(b: BotSession) {
  if (w.barLevel(b) < 1) return null;
  const here = await seated(b, mayTrade(b), (o) => (o.fromMerchant ? 'merchant' : `offer_${String(o.rollKey)}`));
  return here.find((o) => balance(b, o.giveResourceId) >= o.giveAmount) ?? null;
}

async function barEncounter(b: BotSession) {
  if (w.barLevel(b) < 1 || w.ap(b) < config.game.bar.encounter.ap_cost_accept) return null;
  const surplus = w.regolith(b) - regolithReserve(b);
  const open = b.state.cantina.encounters
    .filter((e) => !e.accepted && e.expiresTick > w.tick(b))
    .sort(w.by((e) => [-e.creditsAmount]));
  const here = await seated(b, open, (e) => `encounter_${String(e.createdTick)}`);
  return (
    here.find(
      (e) =>
        e.giveResourceId === null ||
        (e.giveResourceId === 3 ? surplus : balance(b, e.giveResourceId)) >= (e.giveAmount ?? 0),
    ) ?? null
  );
}

export async function barConcern(b: BotSession) {
  const open = b.state.cantina.concerns.filter((c) => !c.resolved && c.expiresTick > w.tick(b));
  const here = await seated(b, open, (c) => `concern_${String(c.createdTick)}`);
  const costs: Partial<Record<string, number>> = config.game.bar.concern.ap_cost;
  const concern = here.find(
    (c) =>
      w.ap(b) >= (costs[c.slug] ?? 0) &&
      (c.slug !== 'mechanic' || bonusKnowledgeId(b) !== null) &&
      (c.slug !== 'stranger' || w.compounds(b) >= config.game.bar.concern.stranger.stake_max),
  );
  return concern ? { id: concern.createdTick, knowledgeId: bonusKnowledgeId(b) } : null;
}

export async function barInformation(b: BotSession) {
  const open = b.state.cantina.informations.filter((c) => !c.resolved && c.expiresTick > w.tick(b));
  const here = await seated(b, open, (c) => `information_${String(c.createdTick)}`);
  // Deva only boosts one of her own fields; without one that can take it, the talk waits.
  const veteran = config.game.bar.information_pool.veteran.knowledge_choices.map(
    (key) => config.knowledge[key as keyof typeof config.knowledge].id,
  );
  const needsChoice = (c: (typeof here)[number]) => c.slug === 'veteran' && c.outcome === 'knowledge_boost';
  const found = here.find((c) => !needsChoice(c) || bonusKnowledgeId(b, veteran) !== null);
  if (!found) return null;
  return { id: found.createdTick, knowledgeId: bonusKnowledgeId(b, needsChoice(found) ? veteran : undefined) };
}

// --- training -------------------------------------------------------------

function trainingFamily(b: BotSession): string | null {
  if (w.ap(b) < 1) return null;
  const rules = config.path_depth;
  const unlock: Record<string, number> = rules.family_unlock_hangar_level;
  const needed: Partial<Record<string, number>> = rules.levelup_ap.mission_family;
  const hall = w.hangarLevel(b);
  const gates: Record<string, number> = rules.building_gate;
  const cap = Math.min(
    rules.max_level,
    Math.max(0, ...Object.entries(gates).map(([level, need]) => (hall >= need ? Number(level) : 0))),
  );
  const sol = rules.training_ap_cap_per_sol.base + capBonus(b.state, 'pilot');
  let best: [string, number] | null = null;
  for (const family of Object.keys(rules.families)) {
    const at = b.state.training.find((t) => t.family === family)?.level ?? 0;
    const need = at >= rules.max_level ? 0 : (needed[String(at + 1)] ?? 0);
    if (hall < (unlock[family] ?? 0) || at >= cap || need <= 0) continue;
    if (sol - dailySpent(b.state, `training:${family}`) < 1) continue;
    if (!best || at < best[1]) best = [family, at];
  }
  return best?.[0] ?? null;
}

// --- the list -------------------------------------------------------------

const post = (name: string, url: string, payload?: Record<string, unknown>) => (b: BotSession) =>
  b.act(name, 'POST', url, payload);

const onRow = (name: string, url: string, when: (b: BotSession) => w.Row | null): Rule =>
  rule(name, when, (b, row) => post(name, url, { building_id: row.buildingId, instance_id: row.instanceId })(b));

const onTile = (
  name: string,
  url: string,
  when: (b: BotSession) => Tile | null,
  extra: Record<string, unknown> = {},
): Rule => rule(name, when, (b, t) => post(name, url, { ...extra, q: t.q, r: t.r })(b));

const flight = (name: string, when: (b: BotSession) => Flight | null): Rule =>
  rule(name, when, (b, f) =>
    post(name, `/colony/hangar/${String(f.ship.bay)}/dispatch`, {
      mission_key: f.mission_key,
      difficulty: f.difficulty,
      target: f.target,
    })(b),
  );

const findFlightRule = (when: typeof findFlight): Rule =>
  rule('dispatch_find_flight', when, (b, c) =>
    post('dispatch_find_flight', `/colony/hangar/${String(c.bay)}/dispatch`, {
      mission_key: 'mission_find_salvage',
      difficulty: 'normal',
      target: { q: c.q, r: c.r },
    })(b),
  );

const INVEST = '/colony/building/invest';
const PLACE = '/colony/building/place';
const REPAIR = '/colony/building/repair';

function focusRules(): Rule[] {
  return [
    flight('focus_expedition_mission', (b) =>
      w.activeObjective(b, 'task_expedition_coverage') ? expeditionMission(b) : null,
    ),
    flight('focus_mission_variety', (b) => (w.activeObjective(b, 'task_mission_variety') ? newMissionKind(b) : null)),
    rule('focus_cantina_circle', cantinaCircle, (b, c) =>
      post('focus_cantina_circle', `/colony/path-depth/character/${c.slug}/invest`, { ap: c.ap })(b),
    ),
    onRow('focus_engineering_levelup', INVEST, (b) =>
      w.preparesFor(b, 'task_engineering_output') && w.activeObjective(b, 'task_engineering_output') && w.ap(b) >= 1
        ? engineeringLevelup(b)
        : null,
    ),
    rule(
      'focus_trust_building',
      (b) => (w.activeObjective(b, 'task_colony_prosperity') && w.ap(b) >= 1 ? trustBuilding(b) : null),
      (b, c) =>
        post('focus_trust_building', PLACE, { building_id: c.building.building_id, q: c.tile.q, r: c.tile.r })(b),
    ),
  ];
}

/** Pays when the Credits cover it, otherwise gives up the least experienced advisor. */
export function sanctionAnswer(b: BotSession): { choice: 'fee' } | { choice: 'advisor'; personell_id: number } {
  const [junior] = b.state.advisors.filter((a) => !isLocked(b.state, a)).sort(w.by((a) => [a.rank, a.personellId]));
  if (!junior || w.credits(b) >= sanctionTerms().fee) return { choice: 'fee' };
  return { choice: 'advisor', personell_id: junior.personellId };
}

export function rules(profile: BotSession['profile']): Rule[] {
  const list: Rule[] = [
    onRow('repair_critical', REPAIR, (b) =>
      w.ap(b) >= repairAp(b.state) ? repairCandidate(b, REPAIR_CRITICAL_PCT, true) : null,
    ),
    rule(
      'answer_sanction',
      (b) => (sanctionOpen(b.state) ? sanctionAnswer(b) : null),
      (b, body) => post('answer_sanction', '/nexus/sanction', body)(b),
    ),
    rule('answer_request', requestAnswer, (b, body) => post('answer_request', '/nexus/request', body)(b)),
    rule('secure_storm_front', secureCandidate, (b, r) =>
      post('secure_storm_front', '/colony/building/secure', {
        building_id: r.building_id,
        instance_id: r.instance_id,
      })(b),
    ),
    onRow('repair_before_storm', REPAIR, repairBeforeStorm),
    rule('hire_advisor', nextHire, (b, id) => post('hire_advisor', '/advisors/hire', { personell_id: id })(b)),
    rule('promote_advisor', promoteCandidate, (b, id) => post('promote_advisor', `/advisors/${String(id)}/promote`)(b)),
    rule('repay_nexus_loan', repaymentCandidate, post('repay_nexus_loan', '/colony/nexus/repay')),
    rule('buy_merchant_item', merchantItem, (b, id) =>
      post('buy_merchant_item', `/colony/merchant/buy/${String(id)}`)(b),
    ),
    rule('open_home_channel', homeChannelWanted, post('open_home_channel', '/colony/home-channel')),
    rule('pay_stipend', stipendTier, (b, tier) => post('pay_stipend', '/colony/stipend', { tier })(b)),
    rule('import_food', delayedImport, (b, o) => post('import_food', '/colony/nexus/import-delayed', o)(b)),
    rule('deliver_nexus_order', deliveryCandidate, post('deliver_nexus_order', '/colony/nexus/deliver')),
    rule('import_compounds_for_delivery', deliveryImport, (b, amount) =>
      post('import_compounds_for_delivery', '/colony/nexus/import-compounds', { amount })(b),
    ),
    onTile('place_agrardom', PLACE, agrardomTile, { building_id: BIO_FACILITY }),
    onRow('feed_colony', INVEST, (b) => (w.ap(b) >= 1 ? feedColony(b) : null)),
    onTile('deep_scan_signal_tile', '/colony/tile/deep-scan', (b) => (plans(b) ? deepScanCandidate(b, isCrate) : null)),
    findFlightRule(crateFlight),
    onTile('invest_find', '/colony/tile/salvage', crateFind),
    rule('place_knowledge_building', knowledgePlacement, (b, c) =>
      post('place_knowledge_building', PLACE, { building_id: c.buildingId, q: c.tile.q, r: c.tile.r })(b),
    ),
    rule('import_compounds_for_building', compoundsImport, (b, amount) =>
      post('import_compounds_for_building', '/colony/nexus/import-compounds', { amount })(b),
    ),
    rule(
      'invest_cc',
      (b) =>
        w.ccLevel(b) < (w.runPhase(b) >= 2 ? 5 : 3) &&
        w.ap(b) >= 1 &&
        !w.apCapped(b, COMMAND_CENTER) &&
        (w.ccLevel(b) !== 1 || w.agrardomPlaced(b)),
      post('invest_cc', INVEST, { building_id: COMMAND_CENTER }),
    ),
    rule(
      'repair_ship_for_flight',
      (b) => (w.ap(b) >= config.game.ship_repair.ap_per_click ? wornShip(b) : null),
      (b, s) => post('repair_ship_for_flight', `/colony/hangar/${String(s.bay)}/repair`)(b),
    ),
    findFlightRule(findFlight),
    rule('dispatch_credit_mission', creditMission, (b, f) =>
      post('dispatch_credit_mission', `/colony/hangar/${String(f.ship.bay)}/dispatch`, {
        mission_key: f.mission_key,
        difficulty: f.difficulty,
      })(b),
    ),
    rule('dispatch_compounds_mission', compoundsMission, (b, s) =>
      post('dispatch_compounds_mission', `/colony/hangar/${String(s.bay)}/dispatch`, {
        mission_key: 'mission_salvage_sweep',
        difficulty: 'normal',
      })(b),
    ),
    onTile('relocate_harvester', PLACE, harvesterTarget, { building_id: HARVESTER, instance_id: 1 }),
    onTile('explore_tile', '/colony/tile/explore', (b) => (lookAroundWaits(b) ? null : exploreCandidate(b))),
    rule('place_building', placeCandidate, (b, c) =>
      post('place_building', PLACE, { building_id: c.building.building_id, q: c.tile.q, r: c.tile.r })(b),
    ),
    onRow('invest_production', INVEST, (b) => (w.ap(b) >= 1 ? productionInvest(b) : null)),
    onTile('explore_tile', '/colony/tile/explore', (b) => (lookAroundWaits(b) ? exploreCandidate(b) : null)),
    onRow('repair_maintenance', REPAIR, (b) =>
      w.ap(b) >= repairAp(b.state) ? repairCandidate(b, REPAIR_MAINTENANCE_PCT, maintenanceMaySpendRegolith(b)) : null,
    ),
    rule(
      'research_knowledge',
      (b) => (w.ap(b) >= 1 ? (w.researchable(b).eligible[0]?.id ?? null) : null),
      (b, id) =>
        post(
          'research_knowledge',
          `/techtree/research/${String(id)}/order`,
          w.levelupReady(b, id) ? { order: 'levelup' } : { order: 'add', ap: 1 },
        )(b),
    ),
    rule('dispatch_mission', reconShip, (b, s) =>
      post('dispatch_mission', `/colony/hangar/${String(s.bay)}/dispatch`, {
        mission_key: 'mission_recon_flight',
        difficulty: 'easy',
      })(b),
    ),
    rule('accept_bar_encounter', barEncounter, (b, e) =>
      post('accept_bar_encounter', `/colony/bar/accept-encounter/${String(e.createdTick)}`)(b),
    ),
    rule('resolve_bar_concern', barConcern, (b, c) =>
      post('resolve_bar_concern', `/colony/bar/concern/${String(c.id)}`, { knowledge_id: c.knowledgeId })(b),
    ),
    rule('resolve_information_encounter', barInformation, (b, c) =>
      post('resolve_information_encounter', `/colony/bar/information-encounter/${String(c.id)}`, {
        knowledge_id: c.knowledgeId,
      })(b),
    ),
    rule('ask_story_guest', storyGuest, (b, c) =>
      c.talkFirst
        ? post('ask_story_guest', `/colony/path-depth/character/${c.slug}/invest`, {
            ap: config.path_depth.conversation_options.short,
          })(b)
        : post('ask_story_guest', '/colony/bar/story')(b),
    ),
    rule('negotiate_bar_offer', haggle, (b, o) =>
      post('negotiate_bar_offer', `/colony/bar/negotiate/${String(o.rollKey)}`)(b),
    ),
    rule('accept_bar_offer', barOffer, (b, o) =>
      post('accept_bar_offer', `/colony/bar/accept/${String(o.rollKey)}`)(b),
    ),
    rule(
      'request_ship',
      (b) => (w.hangarLevel(b) >= 1 && !creditReserveGuardBlocks(b) ? shipToRequest(b) : null),
      (b, id) => post('request_ship', '/colony/hangar/request', { ship_id: id })(b),
    ),
    rule('ask_bartender_advice', bartenderAdvice, (b, id) =>
      post('ask_bartender_advice', '/colony/bar/talk-to-bartender', { knowledge_id: id })(b),
    ),
    onTile('deep_scan_signal_tile', '/colony/tile/deep-scan', (b) => deepScanCandidate(b)),
    onTile('invest_find', '/colony/tile/salvage', investFind),
    rule('train_mission_family', trainingFamily, (b, family) =>
      post('train_mission_family', `/colony/path-depth/mission_family/${family}/invest`, { ap: 1 })(b),
    ),
    rule('converse_character', conversationCandidate, (b, c) =>
      post('converse_character', `/colony/path-depth/character/${c.slug}/invest`, { ap: c.ap })(b),
    ),
  ];
  const at = (name: string) => list.findIndex((r) => r.name === name);

  // The beginner shops first and pays the loan rate with what is left.
  if (profile.horizon <= 1) {
    const [repay] = list.splice(at('repay_nexus_loan'), 1);
    if (repay) list.splice(at('buy_merchant_item') + 1, 0, repay);
  }
  for (const focus of focusRules()) {
    if (profile.horizon <= 1 && focus.name === 'focus_engineering_levelup') continue;
    const before = ['focus_expedition_mission', 'focus_mission_variety'].includes(focus.name)
      ? 'dispatch_credit_mission'
      : 'relocate_harvester';
    list.splice(at(before), 0, focus);
  }
  return list;
}
