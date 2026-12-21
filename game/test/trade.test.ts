import { describe, it } from 'vitest';
import type { GameState } from '../src/state.ts';
import { applyOverrides, applyRowGrants, replaySols, readGolden } from './replayHelpers.ts';

const golden = readGolden('trade');

applyOverrides(golden.overrides);

/** The same shape as ExportTradeGoldenTest::tradeState(). */
const tradeState = (state: GameState) => ({
  imports: state.nexusImports.map((i) => [i.resourceId, i.amount, i.deliverAtTick]),
});

describe('trade parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, applyRowGrants, tradeState);
    },
    60_000,
  );
});
