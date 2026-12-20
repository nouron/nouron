// Port of FindFlightService and the find half of HangarService: a ship fetches a scanned find.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import type { GameState } from '../state.ts';
import { booked } from './ledger.ts';

export const FIND_MISSION = 'mission_find_salvage';

type FindType = 'find_small' | 'find_medium' | 'find_large';
const isFind = (type: string | null): type is FindType =>
  type === 'find_small' || type === 'find_medium' || type === 'find_large';

const canCarry = (shipId: number, type: FindType): boolean =>
  Object.values(config.ships).some((s) => s.id === shipId && (s.find_carry as readonly string[]).includes(type));

const tileAt = (state: GameState, q: number, r: number) => state.tiles.find((t) => t.q === q && t.r === r);

export const findInFlight = (state: GameState, q: number, r: number): boolean =>
  state.missions.some((m) => m.state === 'active' && m.key === FIND_MISSION && m.target?.q === q && m.target.r === r);

function fail(code: string): never {
  throw new RuleError(code);
}

/** Distance, AP and provisions of a flight to this tile, after checking that the ship may fly there. */
export function planFindFlight(state: GameState, shipId: number, q: number | undefined, r: number | undefined) {
  const tile = state.tiles.find((t) => t.q === q && t.r === r);
  if (!tile || tile.eventType === null) fail('invalid_target');
  if (!tile.isDeepScanned) fail('find_not_scanned');
  const type = tile.eventType;
  if (!isFind(type)) fail('invalid_target');
  if (findInFlight(state, tile.q, tile.r)) fail('find_in_flight');
  if (!canCarry(shipId, type)) fail('find_too_large');

  const byRing: Partial<Record<string, number>> = config.missions.catalog.mission_find_salvage.sol_distance_by_ring;
  const distance = byRing[String(tile.ring)] ?? Math.max(1, tile.ring - 1);
  const rules = config.game.finds.flight;
  return { target: { q: tile.q, r: tile.r }, distance, ap: rules.ap_cost, organics: distance * rules.organika_per_sol };
}

/** Brings the find home. False if it is no longer there or the ship cannot carry it. */
export function completeFindFlight(state: GameState, target: { q: number; r: number }, shipId: number): boolean {
  const tile = tileAt(state, target.q, target.r);
  const type = tile?.eventType ?? null;
  if (!tile?.isDeepScanned || !isFind(type) || !canCarry(shipId, type)) return false;
  state.resources.regolith += config.game.finds.types[type].rg;
  booked('find_flight', config.game.finds.types[type].rg);
  tile.eventType = null;
  tile.isDeepScanned = false;
  return true;
}
