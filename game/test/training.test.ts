import { describe, it } from 'vitest';
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, replaySols, readGolden } from './replayHelpers.ts';

const golden = readGolden('hangar-training');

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
