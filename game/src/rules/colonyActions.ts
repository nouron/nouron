// Port of ColonyTileService (deep scan, self-salvage), the stipend and the building teardown (A43).
import { RuleError } from '../action.ts';
import { buildingById, config } from '../data.ts';
import type { GameState } from '../state.ts';
import { apAvailable, spendAp } from './ap.ts';
import { levelOf, supplyCap } from './economy.ts';
import { COMMAND_CENTER, HANGAR, UPLINK_STATION } from './ids.ts';
import { findInFlight } from './findFlight.ts';
import { dailySpent, recordDaily } from './knowledge.ts';
import { booked } from './ledger.ts';

const FREE_SCAN_KEY = 'free_scan';
const FINDS = ['find_small', 'find_medium', 'find_large'] as const;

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
  const free = levelOf(state, UPLINK_STATION) >= from && dailySpent(state, FREE_SCAN_KEY) === 0;
  const cost = free ? 0 : config.game.finds.scan_ap;
  if (apAvailable(state) < cost) fail('no_nav_ap');
  tile.isDeepScanned = true;
  if (free) recordDaily(state, FREE_SCAN_KEY, 1);
  if (cost > 0) spendAp(state, cost);
  state.events.push({ tick: state.tick, event: 'colony.tile_deep_scanned', area: 'colony' });
}

/** Without a hangar the colony digs out a scanned find itself. */
export function salvageFind(state: GameState, q: number, r: number): void {
  const tile = tileAt(state, q, r) ?? fail('tile_not_found');
  if (!tile.isDeepScanned) fail('not_scanned');
  const type = tile.eventType;
  if (!type?.startsWith('find_')) fail('no_find');
  if (type === 'find_false') fail('find_false');
  if (findInFlight(state, q, r)) fail('find_in_flight');
  if (levelOf(state, HANGAR) >= 1) fail('salvage_by_flight');
  const found = FINDS.find((t) => t === type) ?? fail('no_find');
  const { ap, rg } = config.game.finds.types[found];
  if (apAvailable(state) < ap) fail('no_nav_ap');
  spendAp(state, ap);
  state.resources.regolith += rg;
  booked('find_self', rg);
  tile.eventType = null;
  tile.isDeepScanned = false;
  state.events.push({ tick: state.tick, event: 'colony.tile_salvaged', area: 'colony', params: { completed: true } });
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
  state.events.push({ tick, event: 'colony.stipend_purchased', area: 'colony', params: { tier, cost: chosen.cost } });
}

/** Teardown by the player: one level down, free of charge; a construction site on level 0 is cancelled. */
export function teardown(state: GameState, buildingId: number, instanceId: number): void {
  const b =
    state.buildings.find((x) => x.buildingId === buildingId && x.instanceId === instanceId) ??
    fail('instance_not_found');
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
