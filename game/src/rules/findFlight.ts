// Finds: what is left of them, and how the colony or a ship brings them home.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState, Tile } from '../state.ts';
import { booked } from './ledger.ts';

export const FIND_MISSION = 'mission_find_salvage';

export type FindType = 'find_small' | 'find_medium' | 'find_large';
export const isFind = (type: string | null): type is FindType =>
  type === 'find_small' || type === 'find_medium' || type === 'find_large';

const tileAt = (state: GameState, q: number, r: number) => state.tiles.find((t) => t.q === q && t.r === r);

export const findInFlight = (state: GameState, q: number, r: number): boolean =>
  state.missions.some((m) => m.state === 'active' && m.key === FIND_MISSION && m.target?.q === q && m.target.r === r);

export const findLeft = (tile: Tile, type: FindType): number => tile.findAmount ?? config.game.finds.types[type].rg;

/** What one salvage by hand or one drone flight takes from this find. */
export const nextLoad = (tile: Tile, type: FindType): number =>
  Math.min(findLeft(tile, type), config.game.finds.types[type].load);

export const bringsAll = (shipId: number): boolean =>
  Object.values(config.ships).some((s) => s.id === shipId && s.find_salvage === 'all');

function fail(code: string): never {
  throw new RuleError(code);
}

/** Takes Regolith from a find; the last of it frees the tile. */
export function takeFind(tile: Tile, type: FindType, amount: number): void {
  const left = findLeft(tile, type) - amount;
  tile.findAmount = left > 0 ? left : null;
  if (left > 0) return;
  tile.eventType = null;
  tile.isDeepScanned = false;
}

/** Sol tick: what was salvaged by hand reaches the colony. */
export function deliverSalvage(state: GameState): void {
  const rg = state.salvageDue;
  if (rg === 0) return;
  state.resources.regolith += rg;
  state.salvageDue = 0;
  booked('find_self', rg);
  record(state, 'colony.tile_salvaged', { rg });
}

/** Target, AP and provisions of a flight to this tile, after checking that there is something to fetch. */
export function planFindFlight(state: GameState, q: number | undefined, r: number | undefined) {
  const tile = state.tiles.find((t) => t.q === q && t.r === r);
  if (!tile || tile.eventType === null) fail('invalid_target');
  if (!tile.isDeepScanned) fail('find_not_scanned');
  if (!isFind(tile.eventType)) fail('invalid_target');
  if (findInFlight(state, tile.q, tile.r)) fail('find_in_flight');
  const { flight, organika: organics } = config.game.finds;
  return { target: { q: tile.q, r: tile.r }, ap: flight.ap_cost, organics };
}

/** Brings home what the ship takes and returns the Regolith. Null if the find is no longer there. */
export function completeFindFlight(state: GameState, target: { q: number; r: number }, shipId: number): number | null {
  const tile = tileAt(state, target.q, target.r);
  if (!tile?.isDeepScanned || !isFind(tile.eventType)) return null;
  const type = tile.eventType;
  const rg = bringsAll(shipId) ? findLeft(tile, type) : nextLoad(tile, type);
  takeFind(tile, type, rg);
  state.resources.regolith += rg;
  booked('find_flight', rg);
  return rg;
}
