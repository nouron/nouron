import { describe, it } from 'vitest';
import golden from './golden/hangar-training.json' with { type: 'json' };
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, replaySols } from './replayHelpers.ts';

applyOverrides(golden.overrides);

describe('training and data sweep parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, hangarDebug, (state, before) => ({
        ...hangarState(state, before),
        training: [...state.training]
          .sort((a, b) => (a.family < b.family ? -1 : 1))
          .map((t) => [t.family, t.level, t.apSpent]),
      }));
    },
    60_000,
  );
});
