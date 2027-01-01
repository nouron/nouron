// What the bot's rules read: the same facts the PHP bot took from the database and services.
import { openTask, creditsNet } from '../src/api/commandCenter.ts';
import { findAction } from '../src/api/colony.ts';
import { phaseProgress } from '../src/rules/solReport.ts';
import { config, buildingById, researches } from '../src/data.ts';
import { apAvailable, capBonus } from '../src/rules/ap.ts';
import {
  freeSupply,
  isBroken,
  levelOf,
  levelupRegolith,
  placementCost,
  reservesFirstLevel,
  workingLevel,
} from '../src/rules/economy.ts';
import { BAR, BIO_FACILITY, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, UPLINK_STATION } from '../src/rules/ids.ts';
import { apForLevelup, dailyCap, discountedBuildingAp, knowledgeLevel } from '../src/rules/knowledge.ts';
import { findLeft, isFind } from '../src/rules/findFlight.ts';
import { present } from '../src/rules/presence.ts';
import { unitPrice } from '../src/rules/trade.ts';
import type { GameState, Tile } from '../src/state.ts';
import type { BotSession } from './session.ts';

export const PATH_IDS = [31, 44, 52];
export const KNOWLEDGE_BUILDINGS = [53, 46]; // security hub, infirmary
export const PURE_TRUST_BUILDINGS = [32, 50]; // temple, monument

export type Row = GameState['buildings'][number];
export type Ship = GameState['ships'][number];

/** PHP's array comparison: the first differing element decides. */
export function order(a: (number | string)[], b: (number | string)[]): number {
  for (const [i, x] of a.entries()) {
    const y = b[i];
    if (y !== undefined && x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

export const by =
  <T>(key: (item: T) => (number | string)[]) =>
  (a: T, b: T): number =>
    order(key(a), key(b));

export const ap = (b: BotSession): number => apAvailable(b.state);
export const tick = (b: BotSession): number => b.state.tick;
export const credits = (b: BotSession): number => b.state.resources.credits;
export const regolith = (b: BotSession): number => b.state.resources.regolith;
export const organics = (b: BotSession): number => b.state.resources.organics;
export const compounds = (b: BotSession): number => b.state.resources.compounds;
export const supplyFree = (b: BotSession): number => freeSupply(b.state);
export const runPhase = (b: BotSession): number => b.state.run.phase;
export const level = (b: BotSession, buildingId: number): number => levelOf(b.state, buildingId);
export const ccLevel = (b: BotSession): number => level(b, COMMAND_CENTER);
export const hangarLevel = (b: BotSession): number => workingLevel(b.state, HANGAR);
export const barLevel = (b: BotSession): number => workingLevel(b.state, BAR);
export const rows = (b: BotSession, buildingId: number): Row[] =>
  b.state.buildings.filter((x) => x.buildingId === buildingId).sort(by((x) => [x.instanceId]));
export const isPlaced = (b: BotSession, buildingId: number): boolean =>
  b.state.buildings.some((x) => x.buildingId === buildingId && x.tileX !== null);
export const agrardomPlaced = (b: BotSession): boolean => isPlaced(b, BIO_FACILITY);
export const uplinkStanding = (b: BotSession): boolean => workingLevel(b.state, UPLINK_STATION) >= 1;

export const maxLevelReached = (row: Row): boolean => {
  const max = buildingById(row.buildingId).maxLevel;
  return max !== null && row.level >= max;
};

/** Regolith the next invest click on this row charges; a running cycle has paid already. */
export function regolithDue(row: Row): number {
  if (row.apSpent > 0 || reservesFirstLevel(row)) return 0;
  return levelupRegolith(row.buildingId, row.level + 1);
}

export const levelupAp = (b: BotSession, base: number): number => discountedBuildingAp(b.state, base);

export const ccGated = (b: BotSession, row: Row): boolean =>
  row.buildingId !== COMMAND_CENTER && ccLevel(b) < row.level + 1 - config.game.building_cc_level_offset;

export function apCapped(b: BotSession, buildingId: number, instanceId = 1): boolean {
  const row = b.state.buildings.find((x) => x.buildingId === buildingId && x.instanceId === instanceId);
  if (row && isBroken(row)) return true; // takes no AP until it is repaired
  const cap = config.game.build.ap_cap_per_sol.base + capBonus(b.state, 'engineer');
  const spent = row?.apCapTick === b.state.tick ? row.apCapSpent : 0;
  return cap - spent < 1;
}

export const supplyGated = (row: Row): boolean =>
  row.buildingId !== COMMAND_CENTER && row.buildingId !== HOUSING && buildingById(row.buildingId).supplyCost > 0;

export const levelupWorkplaces = (row: Row): number =>
  reservesFirstLevel(row) ? 0 : buildingById(row.buildingId).supplyCost;

export function canPay(b: BotSession, buildingId: number): boolean {
  const cost = placementCost(buildingId);
  return regolith(b) >= cost.regolith && compounds(b) >= cost.compounds;
}

export const regolithTile = (tile: Tile | undefined): tile is Tile => tile?.tileType.startsWith('regolith_') === true;
export const tileAt = (b: BotSession, q: number | null, r: number | null): Tile | undefined =>
  b.state.tiles.find((t) => t.q === q && t.r === r);
export const tilesByRing = (b: BotSession): Tile[] => [...b.state.tiles].sort(by((t) => [t.ring, t.q, t.r]));
export const occupied = (b: BotSession, tile: Tile): boolean =>
  b.state.buildings.some((x) => x.tileX === tile.q && x.tileY === tile.r);

/** First colony-zone tile a regular building may be placed on. */
export function freeZoneTile(b: BotSession): Tile | null {
  return (
    tilesByRing(b).find(
      (t) =>
        t.isColonyZone &&
        (t.q !== 0 || t.r !== 0) &&
        t.isExplored &&
        t.tileType === 'terrain_empty' &&
        (!t.eventType?.startsWith('find_') || (t.isDeepScanned && t.eventType === 'find_false')) &&
        !occupied(b, t),
    ) ?? null
  );
}

export const scannedFinds = (b: BotSession) =>
  tilesByRing(b).flatMap((tile) => {
    const type = tile.eventType;
    if (!tile.isDeepScanned || !isFind(type)) return [];
    const def = config.game.finds.types[type];
    const loads = Math.ceil(findLeft(tile, type) / def.load);
    return [{ tile, type, def, loads, action: findAction(b.state, tile, type) }];
  });

const shipRules = (shipId: number) => {
  const found = Object.values(config.ships).find((s) => s.id === shipId);
  if (!found) throw new Error(`unknown ship ${String(shipId)}`);
  return found;
};

const REQUIRED_LEVEL: Partial<Record<number, number>> = { 85: 1, 47: 2, 37: 3 };
export const shipLevel = (shipId: number): number => REQUIRED_LEVEL[shipId] ?? 1;

const inactive = (b: BotSession, ship: Ship): boolean =>
  ship.bay !== null && hangarLevel(b) < Math.max(shipLevel(ship.shipId), ship.bay, 1);

/** Docked ships the hall can operate, oldest first. */
export const dockedShips = (b: BotSession): Ship[] =>
  b.state.ships.filter((s) => s.state === 'docked' && !inactive(b, s)).sort(by((s) => [s.id]));

const cents = (value: number): number => Math.round(value * 100) / 100;
/** A ship only starts if it comes home with status points left. */
export const readyFor = (ship: Ship, distance: number): boolean =>
  cents(ship.statusPoints - cents(shipRules(ship.shipId).wear_per_sol * 2 * distance)) > 0;

export function missionApBase(distance: number): number {
  const table: Record<string, number> = config.missions.ap_by_distance;
  return table[String(distance)] ?? Object.values(table).at(-1) ?? 0;
}

export const knowledgeIds = (): number[] => Object.values(config.knowledge).map((k) => k.id);
export const knowledgeEntry = (id: number) => {
  const found = Object.entries(config.knowledge).find(([, k]) => k.id === id);
  if (!found) throw new Error(`unknown knowledge ${String(id)}`);
  return { key: found[0], rules: found[1] };
};
export const knowledgeByKey = (b: BotSession, key: string): number =>
  knowledgeLevel(b.state, key as keyof typeof config.knowledge);

export function knowledgeCost(b: BotSession, id: number, at: number): number {
  const costs: Partial<Record<string, number>> = knowledgeEntry(id).rules.levelup_costs;
  return apForLevelup(b.state, costs, at);
}

const knowledgeRow = (b: BotSession, id: number) => b.state.knowledge.find((k) => k.researchId === id);

export const levelupReady = (b: BotSession, id: number): boolean =>
  (knowledgeRow(b, id)?.apSpent ?? 0) >= knowledgeCost(b, id, knowledgeRow(b, id)?.level ?? 0);

/** Knowledge research could take right now, lowest id first; ccBlocked if the CC gate holds any back. */
export function researchable(b: BotSession) {
  const caps: Partial<Record<string, number>> = config.game.knowledge_cc_level_cap;
  const eligible: { id: number; level: number; apSpent: number }[] = [];
  let ccBlocked = false;
  for (const id of knowledgeIds().sort((x, y) => x - y)) {
    const row = knowledgeRow(b, id);
    const at = row?.level ?? 0;
    if (at >= 5) continue;
    const research = researches.find((r) => r.id === id);
    if (!research || level(b, research.requiredBuildingId) < research.requiredBuildingLevel) continue;
    const requiredCc = caps[String(at + 1)];
    if (requiredCc !== undefined && ccLevel(b) < requiredCc) {
      ccBlocked = true;
      continue;
    }
    if (dailyCap(b.state, id).remaining < 1 && !levelupReady(b, id)) continue;
    eligible.push({ id, level: at, apSpent: row?.apSpent ?? 0 });
  }
  return { eligible, ccBlocked };
}

/** Open objective cards the player can read. */
export function visibleObjectives(b: BotSession): string[] {
  const progress = phaseProgress(b.state, (key) => key);
  if (!('objectives' in progress)) return [];
  return b.state.run.objectives.filter((_, i) => progress.objectives?.[i]?.revealed).map((o) => o.taskKey);
}

/** The card a one-card player works on: the first that is not fulfilled yet (owner 2026-12-31). */
export const currentCard = (b: BotSession): string | null =>
  b.state.run.objectives.find((o) => o.completedAt === null)?.taskKey ?? null;
export const preparesFor = (b: BotSession, task: string): boolean =>
  b.profile.horizon > 1 && (!b.profile.oneCard || currentCard(b) === task);
export const activeObjective = (b: BotSession, task: string): boolean =>
  visibleObjectives(b).includes(task) &&
  b.state.run.objectives.some((o) => o.taskKey === task && o.completedAt === null);

export function deliveryOrder(b: BotSession) {
  const task = config.game.run.tasks.task_nexus_delivery;
  const open = openTask(b.state, 'task_nexus_delivery', 'colony.nexus_delivery', task.interval);
  if (!open) return null;
  return {
    ...open,
    goods: {
      regolith: { need: task.packet_regolith, have: regolith(b) },
      organics: { need: task.packet_organics, have: organics(b) },
      compounds: { need: task.packet_compounds, have: compounds(b) },
    },
  };
}

export function repaymentOrder(b: BotSession) {
  const { rate, interval } = config.game.run.tasks.task_nexus_repayment;
  const open = openTask(b.state, 'task_nexus_repayment', 'colony.nexus_repayment', interval);
  if (!open) return null;
  const planned = Math.max(0, config.game.run.start_loan - open.done * rate);
  return { ...open, due: rate + Math.max(0, b.state.run.nexusDebt - planned), credits: credits(b) };
}

export function deliveryReserve(b: BotSession, good: 'regolith' | 'compounds'): number {
  if (!preparesFor(b, 'task_nexus_delivery')) return 0;
  const open = deliveryOrder(b);
  if (!open || b.profile.horizon < open.next_tick - tick(b)) return 0;
  return open.goods[good].need;
}

/** `always`: keep the rate for optional shopping as long as the objective is open. */
export function repaymentReserve(b: BotSession, always = false): number {
  if (!preparesFor(b, 'task_nexus_repayment')) return 0;
  const open = repaymentOrder(b);
  if (!open || (!always && b.profile.horizon < open.next_tick - tick(b))) return 0;
  return open.due;
}

export const creditsFlowNet = (b: BotSession): number => creditsNet(b.state);
export const upkeepGap = (b: BotSession): number => Math.max(0, -creditsFlowNet(b));
export const importCost = (b: BotSession, amount: number): number => unitPrice(b.state, 4) * amount;

/** Seats today's guests like the server does on the first look, and keeps that. */
export async function inCast(b: BotSession, key: string): Promise<boolean> {
  const before = JSON.stringify(b.state.cantina.cast);
  const result = present(b.state, key);
  if (JSON.stringify(b.state.cantina.cast) !== before) await b.persist();
  return result;
}

export const harvesterRow = (b: BotSession): Row | undefined => rows(b, HARVESTER)[0];
export const knowledge = (b: BotSession, key: keyof typeof config.knowledge): number => knowledgeLevel(b.state, key);
