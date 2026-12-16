import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { act } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import golden from './golden/actions.json' with { type: 'json' };
import { applyDebug, snapshot, type Step } from './replayHelpers.ts';

describe('colony actions parity with PHP', () => {
  it('has data for the knobs it relies on', () => {
    expect(config.game.build.ap_cap_per_sol.base).toBe(1);
  });

  it.each(golden)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      let state = newRun(BigInt(seed));
      steps.forEach(({ step, result, state: expected }, index) => {
        const current = step as Step;
        const before = state;
        let actual: Record<string, unknown> = { ok: true };
        if (current.type === 'sol' || current.type === 'grant') {
          state = applyDebug(state, current);
        } else {
          const outcome = act(state, current);
          if (outcome.ok) {
            state = outcome.state;
            actual = { ok: true, ...outcome.info };
            if (current.type !== 'research') delete actual.leveledUp;
          } else {
            actual = { ok: false, error: outcome.error };
          }
        }
        const label = `step ${index} ${JSON.stringify(step)}`;
        expect(actual, label).toEqual(result);
        expect(snapshot(state, before), label).toEqual(expected);
      });
    },
    60_000,
  );
});
