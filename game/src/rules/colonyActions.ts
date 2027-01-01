// Deep scan, self-salvage, the stipend and the building teardown (A43).
import { RuleError } from '../action.ts';
import { buildingById, config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { apAvailable, spendAp } from './ap.ts';
import { supplyCap, workingLevel } from './economy.ts';
import { COMMAND_CENTER, HARVESTER, UPLINK_STATION } from './ids.ts';
import { findGoods, findInFlight, isFind, nextLoad, takeFind } from './findFlight.ts';
import { dailySpent, recordDaily } from './knowledge.ts';

const FREE_SCAN_KEY = 'free_scan';

function fail(code: string): never {
  throw new RuleError(code);
}

const tileAt = (state: GameState, q: number, r: number) => state.tiles.find((t) => t.q === q && t.r === r);

export function deepScan(state: GameState, q: number, r: number): void {
  const tile = tileAt(state, q, r) ?? fail('tile_not_found');
  if (!tile.isExplored) fail('not_explored');
  if (tile.eventType === null) fail('no_signal');
  if (tile.isDeepScanned) fail('already_scanned');
  const from = config.game.finds.free_scan_uplink_level;
  const free = workingLevel(state, UPLINK_STATION) >= from && dailySpent(state, FREE_SCAN_KEY) === 0;
  const cost = free ? 0 : config.game.finds.scan_ap;
  if (apAvailable(state) < cost) fail('no_nav_ap');
  tile.isDeepScanned = true;
  if (free) recordDaily(state, FREE_SCAN_KEY, 1);
  if (cost > 0) spendAp(state, cost);
  record(state, 'colony.tile_deep_scanned');
}

/** The colony digs out one load of a scanned find itself; it arrives with the next Sol. */
export function salvageFind(state: GameState, q: number, r: number): void {
  const tile = tileAt(state, q, r) ?? fail('tile_not_found');
  if (!tile.isDeepScanned) fail('not_scanned');
  const type = tile.eventType;
  if (type === 'find_false') fail('find_false');
  if (!isFind(type)) fail('no_find');
  if (findInFlight(state, q, r)) fail('find_in_flight');
  const { types, organika } = config.game.finds;
  const { ap } = types[type];
  if (apAvailable(state) < ap) fail('no_nav_ap');
  if (state.resources.organics < organika) fail('no_organika');
  spendAp(state, ap);
  state.resources.organics -= organika;
  const amount = nextLoad(tile, type);
  if (findGoods(type) === 'compounds') state.compoundsDue += amount;
  else state.salvageDue += amount;
  takeFind(tile, type, amount);
}

/** One stipend per Sol; its trust counts at the next Sol change. */
export function stipend(state: GameState, tier: string): void {
  const tiers: Partial<Record<string, { cost: number; event_key: string }>> = config.game.stipend.tiers;
  const chosen = tiers[tier] ?? fail('invalid_tier');
  const tick = state.tick + 1;
  const keys = Object.values(tiers).map((t) => t?.event_key);
  if (state.trustEvents.some((e) => e.tick === tick && keys.includes(e.type))) fail('stipend_already_used');
  if (state.resources.credits < chosen.cost) fail('stipend_no_credits');
  state.resources.credits -= chosen.cost;
  state.trustEvents.push({ tick, type: chosen.event_key });
  record(state, 'colony.stipend_purchased', { tier, cost: chosen.cost }, tick);
}

/** Teardown by the player: one level down, free of charge; a construction site on level 0 is cancelled. */
export function teardown(state: GameState, buildingId: number, instanceId: number): void {
  const b =
    state.buildings.find((x) => x.buildingId === buildingId && x.instanceId === instanceId) ??
    fail('instance_not_found');
  // The only source of Regolith; it can only be moved (owner 2026-12-29).
  if (buildingId === HARVESTER) fail('harvester_no_teardown');
  const isCc = buildingId === COMMAND_CENTER;
  if (!isCc && b.level === 0 && b.tileX === null) fail('not_placed');
  if (isCc ? b.level <= 1 : b.level <= 0 && b.tileX === null) fail('min_level');
  b.level = Math.max(0, b.level - 1);
  b.statusPoints = buildingById(buildingId).maxStatusPoints;
  b.apSpent = 0;
  if (b.level === 0) {
    b.tileX = null;
    b.tileY = null;
    b.pendingUntilTick = null;
    b.outageUntilTick = null;
  }
  // Lost housing lowers the colonists at once.
  state.resources.supply = supplyCap(state);
}
