import { buildingById, config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { buildingConfig } from './economy.ts';
import { booked } from './ledger.ts';

export const RESOURCE_KEYS = new Map([
  [3, 'regolith'],
  [4, 'compounds'],
  [5, 'organics'],
] as const);

/**
 * A building that loses all status points drops a level; a strong hub recycles parts. On level 1 it stays,
 * broken, until it is repaired. `hubLevel` is the one the phase started with: it may be this very building.
 */
export function levelDown(state: GameState, b: GameState['buildings'][number], hubLevel: number): void {
  if (b.level <= 1) {
    b.statusPoints = 0;
    record(state, 'colony.building_broken', { building_id: b.buildingId, instance_id: b.instanceId });
    return;
  }
  b.level -= 1;
  b.statusPoints = buildingById(b.buildingId).maxStatusPoints;
  record(state, 'techtree.level_down', {
    entity_type: 'building',
    entity_name: buildingById(b.buildingId).name,
    new_level: b.level,
    tech_id: b.buildingId,
    instance_id: b.instanceId,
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
