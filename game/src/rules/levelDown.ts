import { buildingById, config } from '../data.ts';
import type { GameState } from '../state.ts';
import { buildingConfig, levelOf } from './economy.ts';
import { SECURITY_HUB } from './ids.ts';

export const RESOURCE_KEYS = new Map([
  [3, 'regolith'],
  [4, 'compounds'],
  [5, 'organics'],
] as const);

/** A building that loses all status points drops a level (never below 1); a strong hub recycles parts. */
export function levelDown(state: GameState, b: GameState['buildings'][number]): void {
  b.level = Math.max(1, b.level - 1);
  b.statusPoints = buildingById(b.buildingId).maxStatusPoints;
  state.events.push({ tick: state.tick, event: 'techtree.level_down', area: 'techtree' });

  const { recycle_min_level: minLevel, recycle_pct: pct } = config.buildings.securityHub;
  if (levelOf(state, SECURITY_HUB) < minLevel) return;
  const cost = buildingConfig(b.buildingId)?.build_cost ?? {};
  for (const [id, key] of RESOURCE_KEYS) {
    const base = cost[String(id)];
    if (base !== undefined) state.resources[key] += Math.max(1, Math.floor(base * pct));
  }
}
