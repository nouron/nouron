import { describe, it } from 'vitest';
import golden from './golden/hangar.json' with { type: 'json' };
import rewards from './golden/hangar-rewards.json' with { type: 'json' };
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, replaySols } from './replayHelpers.ts';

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
