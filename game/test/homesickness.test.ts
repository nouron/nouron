// The longer the mission lasts, the more the colonists miss home (owner 2026-12-31).
import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { newRun } from '../src/rules/newRun.ts';
import { nextTrust, trustBreakdown } from '../src/rules/tick.ts';

const rules = config.game.trust.homesickness;
const { points } = rules;
afterEach(() => {
  rules.points = points;
});

const at = (tick: number) => ({ ...newRun(7n), tick });

describe('homesickness', () => {
  it('takes trust step by step with the length of the mission', () => {
    rules.points = 1;
    const cost = (tick: number) => trustBreakdown(at(tick)).homesick;
    const { every_sols: step } = rules;
    expect([0, step - 1, step, 2 * step - 1, 10 * step].map(cost)).toEqual([0, 0, -1, -1, -10]);
  });

  it('is part of the total and of the preview for the next Sol', () => {
    rules.points = 3;
    const before = at(rules.every_sols - 1);
    before.resources.organics = 1000;
    const after = { ...before, tick: rules.every_sols, trustEvents: [] };
    expect(trustBreakdown(after).total).toBe(trustBreakdown({ ...before, trustEvents: [] }).total - 3);
    rules.points = 0;
    const without = nextTrust(before);
    rules.points = 3;
    expect(nextTrust(before)).toBe(without - 3);
  });
});
