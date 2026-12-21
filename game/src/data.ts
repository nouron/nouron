// Game data: values in data/config (with their balance history), reference rows in data/reference.json.
import configData from './data/config.ts';
import reference from './data/reference.json' with { type: 'json' };

export { reference };

export const config = configData;

interface BuildingOverrides {
  id: number;
  decay_rate?: number;
  supply_cost?: number;
  max_status_points?: number;
  max_level?: number | null;
  max_instances?: number | null;
}

export interface Building {
  id: number;
  name: string;
  phase: number;
  apForLevelup: number;
  requiredBuildingId: number | null;
  requiredBuildingLevel: number | null;
  decayRate: number;
  supplyCost: number;
  maxStatusPoints: number;
  maxLevel: number | null;
  maxInstances: number | null;
  isInstanced: boolean;
}

const overrides = new Map(Object.values<BuildingOverrides>(config.buildings).map((b) => [b.id, b]));

// config wins over the reference rows, like game:sync-config. An explicit null in config counts.
export const buildings: readonly Building[] = reference.buildings.map((row) => {
  const cfg: BuildingOverrides = overrides.get(row.id) ?? { id: row.id };
  return {
    id: row.id,
    name: row.name,
    phase: row.phase,
    apForLevelup: row.ap_for_levelup,
    requiredBuildingId: row.required_building_id,
    requiredBuildingLevel: row.required_building_level,
    decayRate: cfg.decay_rate ?? row.decay_rate,
    supplyCost: cfg.supply_cost ?? row.supply_cost,
    maxStatusPoints: cfg.max_status_points ?? row.max_status_points,
    maxLevel: cfg.max_level === undefined ? row.max_level : cfg.max_level,
    maxInstances: cfg.max_instances === undefined ? row.max_instances : cfg.max_instances,
    isInstanced: row.is_instanced === 1,
  };
});

export function buildingById(id: number): Building {
  const building = buildings.find((b) => b.id === id);
  if (!building) throw new Error(`unknown building ${id}`);
  return building;
}

export const researches = reference.researches.map((row) => ({
  id: row.id,
  apForLevelup: row.ap_for_levelup,
  requiredBuildingId: row.required_building_id,
  requiredBuildingLevel: row.required_building_level,
  maxStatusPoints: row.max_status_points,
  supplyCost: row.supply_cost,
}));
