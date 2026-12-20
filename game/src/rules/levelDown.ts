import { buildingById, config } from '../data.ts';
import type { GameState } from '../state.ts';
import { buildingConfig } from './economy.ts';
import { booked } from './ledger.ts';

export const RESOURCE_KEYS = new Map([
  [3, 'regolith'],
  [4, 'compounds'],
  [5, 'organics'],
] as const);

/**
 * A building that loses all status points drops a level (never below 1); a strong hub recycles parts.
 * `hubLevel` is the one the phase started with, as in PHP: it may be this very building that drops.
 */
export function levelDown(state: GameState, b: GameState['buildings'][number], hubLevel: number): void {
  b.level = Math.max(1, b.level - 1);
  b.statusPoints = buildingById(b.buildingId).maxStatusPoints;
  state.events.push({
    tick: state.tick,
    event: 'techtree.level_down',
    area: 'techtree',
    params: {
      entity_type: 'building',
      entity_name: buildingById(b.buildingId).name,
      new_level: b.level,
      tech_id: b.buildingId,
      instance_id: b.instanceId,
    },
  });

  const { recycle_min_level: minLevel, recycle_pct: pct } = config.buildings.securityHub;
  if (hubLevel < minLevel) return;
  const cost = buildingConfig(b.buildingId)?.build_cost ?? {};
  for (const [id, key] of RESOURCE_KEYS) {
    const base = cost[String(id)];
    if (base === undefined) continue;
    const returned = Math.max(1, Math.floor(base * pct));
    state.resources[key] += returned;
    if (key === 'regolith') booked('recycle', returned);
  }
}
