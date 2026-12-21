import { describe, it } from 'vitest';
import type { GameState } from '../src/state.ts';
import { applyOverrides, applyRowGrants, replaySols, readGolden } from './replayHelpers.ts';

const golden = readGolden('colony');

/** The same shape as ExportColonyGoldenTest::tileState(). */
const tileState = (state: GameState) => ({
  finds: state.tiles
    .filter((t) => t.eventType !== null || t.isDeepScanned)
    .sort((a, b) => a.q - b.q || a.r - b.r)
    .map((t) => [t.q, t.r, t.eventType, t.isDeepScanned]),
});

describe('colony actions parity with PHP', () => {
  applyOverrides(golden.overrides);
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, applyRowGrants, tileState);
    },
    60_000,
  );
});
