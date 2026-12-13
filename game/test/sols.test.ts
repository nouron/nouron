import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import golden from './golden/sols.json' with { type: 'json' };
import { applyDebug, type DebugStep, snapshot } from './replayHelpers.ts';

// The recorder raised the odds of encounters; change the same knobs here (Vitest isolates each test file).
for (const [path, value] of Object.entries(golden.overrides)) {
  const keys = path.split('.').slice(1);
  const last = keys.pop() ?? '';
  let node = config.game as unknown as Record<string, unknown>;
  for (const key of keys) node = node[key] as Record<string, unknown>;
  node[last] = value;
}

/** The same shape as ExportSolGoldenTest::solState(). */
const solState = (state: GameState) => ({
  run: [state.run.status, state.run.phase, state.run.failReason],
  objectives: state.run.objectives.map((o) => [o.taskKey, o.current, o.best, o.completedAt]),
  score: state.run.score,
  locked: [...state.advisors]
    .sort((a, b) => a.personellId - b.personellId)
    .flatMap((a) => (a.lockedUntilTick === null ? [] : [[a.personellId, a.lockedUntilTick]])),
  plague: state.plague && [state.plague.untilTick, state.plague.apReduction],
  outages: [...state.buildings]
    .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
    .flatMap((b) => (b.outageUntilTick === null ? [] : [[b.buildingId, b.instanceId, b.outageUntilTick]])),
});

describe('whole Sol parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      let state = newRun(BigInt(seed));
      steps.forEach(({ step, result, state: expected }, index) => {
        const current = step as Action | DebugStep;
        const before = state;
        let actual: Record<string, unknown> = { ok: true };
        if (current.type === 'grant') {
          state = applyDebug(state, current);
        } else {
          const outcome = act(state, current.type === 'sol' ? { type: 'endSol' } : current);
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
        expect({ ...snapshot(state, before), ...solState(state) }, label).toEqual(expected);
      });
    },
    60_000,
  );
});
