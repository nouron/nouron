import { describe, expect, it } from 'vitest';
import { buildingById } from '../src/data.ts';

describe('instanced buildings', () => {
  it('follow is_instanced of the reference data, not max_instances', () => {
    expect(buildingById(28).isInstanced).toBe(true);
    expect(buildingById(25).isInstanced).toBe(false);
  });
});
