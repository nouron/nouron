import { describe, it } from 'vitest';
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, replaySols, readGolden } from './replayHelpers.ts';

const golden = readGolden('hangar');
const rewards = readGolden('hangar-rewards');
applyOverrides(golden.overrides);

describe('hangar parity with PHP', () => {
  it.each([...golden.runs, ...rewards.runs])(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, hangarDebug, hangarState);
    },
    60_000,
  );
});
