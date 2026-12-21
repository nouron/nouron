import { describe, it } from 'vitest';
import { applyOverrides, replaySols, readGolden } from './replayHelpers.ts';

const golden = readGolden('sols');

applyOverrides(golden.overrides);

describe('whole Sol parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps);
    },
    60_000,
  );
});
