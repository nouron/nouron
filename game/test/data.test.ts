import { describe, expect, it } from 'vitest';
import { buildings, buildingById } from '../src/data.ts';

describe('reference data with config overrides (game:sync-config)', () => {
  it('takes mechanic values from config/buildings.php', () => {
    expect(buildingById(27)).toMatchObject({ name: 'building_harvester', maxInstances: 1 });
    expect(buildingById(50).maxLevel).toBe(1);
    expect(buildings).toHaveLength(13);
  });

  it('throws on an unknown building id', () => {
    expect(() => buildingById(999)).toThrow('999');
  });
});
