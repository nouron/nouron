// Finds: what is left of them, and how the colony or a ship brings them home.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState, Tile } from '../state.ts';
import { booked } from './ledger.ts';

export const FIND_MISSION = 'mission_find_salvage';

export const FIND_TYPES = ['find_small', 'find_medium', 'find_large', 'find_crate'] as const;
export type FindType = (typeof FIND_TYPES)[number];
export const isFind = (type: string | null): type is FindType => FIND_TYPES.some((f) => f === type);

/** Finds are Regolith, the crates of the supply drop hold compounds. */
export const findGoods = (type: FindType): 'regolith' | 'compounds' =>
  type === 'find_crate' ? 'compounds' : 'regolith';

export function findTotal(type: FindType): number {
  const def = config.game.finds.types[type];
  return 'compounds' in def ? def.compounds : def.rg;
}

const tileAt = (state: GameState, q: number, r: number) => state.tiles.find((t) => t.q === q && t.r === r);

export const findInFlight = (state: GameState, q: number, r: number): boolean =>
  state.missions.some((m) => m.state === 'active' && m.key === FIND_MISSION && m.target?.q === q && m.target.r === r);

export const findLeft = (tile: Tile, type: FindType): number => tile.findAmount ?? findTotal(type);

/** What one salvage by hand or one drone flight takes from this find. */
export const nextLoad = (tile: Tile, type: FindType): number =>
  Math.min(findLeft(tile, type), config.game.finds.types[type].load);

export const bringsAll = (shipId: number): boolean =>
  Object.values(config.ships).some((s) => s.id === shipId && s.find_salvage === 'all');

function fail(code: string): never {
  throw new RuleError(code);
}

/** Takes a load from a find; the last of it frees the tile. */
export function takeFind(tile: Tile, type: FindType, amount: number): void {
  const left = findLeft(tile, type) - amount;
  tile.findAmount = left > 0 ? left : null;
  if (left > 0) return;
  tile.eventType = null;
  tile.isDeepScanned = false;
}

/** Sol tick: what was salvaged by hand reaches the colony. */
export function deliverSalvage(state: GameState): void {
  const { salvageDue: rg, compoundsDue: compounds } = state;
  if (rg === 0 && compounds === 0) return;
  state.resources.regolith += rg;
  state.resources.compounds += compounds;
  state.salvageDue = 0;
  state.compoundsDue = 0;
  if (rg > 0) booked('find_self', rg);
  record(state, 'colony.tile_salvaged', { rg, compounds });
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

/** Brings home what the ship takes and returns it. Null if the find is no longer there. */
export function completeFindFlight(
  state: GameState,
  target: { q: number; r: number },
  shipId: number,
): Record<string, number> | null {
  const tile = tileAt(state, target.q, target.r);
  if (!tile?.isDeepScanned || !isFind(tile.eventType)) return null;
  const type = tile.eventType;
  const amount = bringsAll(shipId) ? findLeft(tile, type) : nextLoad(tile, type);
  const goods = findGoods(type);
  takeFind(tile, type, amount);
  state.resources[goods] += amount;
  if (goods === 'regolith') booked('find_flight', amount);
  return { [goods]: amount };
}
