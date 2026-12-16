import { describe, it } from 'vitest';
import golden from './golden/sols.json' with { type: 'json' };
import { applyOverrides, replaySols } from './replayHelpers.ts';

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
