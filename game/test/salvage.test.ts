import { describe, it } from 'vitest';
import type { GameState } from '../src/state.ts';
import golden from './golden/hangar-salvage.json' with { type: 'json' };
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, type DebugStep, replaySols } from './replayHelpers.ts';

applyOverrides(golden.overrides);

function debug(state: GameState, step: DebugStep): GameState {
  const next = hangarDebug(state, step);
  const { find } = step as { find?: { q: number; r: number; kind: string; scanned: boolean } };
  const tile = find && next.tiles.find((t) => t.q === find.q && t.r === find.r);
  if (tile) Object.assign(tile, { eventType: find.kind, isDeepScanned: find.scanned });
  return next;
}

describe('salvage flight and data sweep parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, debug, (state, before) => ({
        ...hangarState(state, before),
        finds: state.tiles
          .filter((t) => t.eventType !== null || t.isDeepScanned)
          .sort((a, b) => a.q - b.q || a.r - b.r)
          .map((t) => [t.q, t.r, t.eventType, t.isDeepScanned]),
      }));
    },
    60_000,
  );
});
