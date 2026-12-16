import { describe, expect, it } from 'vitest';
import { newRun } from '../src/rules/newRun.ts';
import { failReason, opening, phase1Criteria } from '../src/rules/run.ts';
import golden from './golden/run.json' with { type: 'json' };

describe('run checks parity with PHP', () => {
  it('judges 300 random situations like PHP', () => {
    const template = newRun(1n);
    golden.forEach((situation, index) => {
      const state = structuredClone(template);
      state.tick = situation.tick;
      state.run.phase = situation.phase;
      state.run.nexusDebt = situation.nexusDebt;
      state.resources.trust = situation.trust;
      state.advisors = situation.advisors.map((personellId) => ({
        personellId,
        rank: 1,
        activeTicks: 0,
        lockedUntilTick: null,
      }));
      const [base] = template.buildings;
      state.buildings = situation.buildings.map((b) => ({ ...(base as (typeof template.buildings)[number]), ...b }));

      const label = `case ${index}`;
      expect(phase1Criteria(state), label).toEqual(situation.criteria);
      expect(failReason(state), label).toBe(situation.fail);
      expect(opening(state), label).toBe(situation.opening);
    });
  });
});
