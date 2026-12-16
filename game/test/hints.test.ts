import { config } from '../src/data.ts';
import { describe, it } from 'vitest';
import { activeHint, hintList } from '../src/rules/hints.ts';
import type { GameState } from '../src/state.ts';
import { hangarDebug, hangarState } from './hangarHelpers.ts';
import { applyOverrides, readGolden, type DebugStep, replaySols } from './replayHelpers.ts';
import { expect } from 'vitest';

const golden = readGolden('hints');
applyOverrides(golden.overrides);

function debug(state: GameState, step: DebugStep): GameState {
  const next = hangarDebug(state, step);
  const { find } = step as { find?: { q: number; r: number; kind: string; scanned: boolean } };
  const tile = find && next.tiles.find((t) => t.q === find.q && t.r === find.r);
  if (tile) Object.assign(tile, { eventType: find.kind, isDeepScanned: find.scanned });
  return next;
}

/** The warning asked about tiles with a fifth of their Regolith left, like the recorder does. */
function warnsWithDepletedTiles(state: GameState): boolean {
  const limits: Partial<Record<string, number>> = config.game.harvester.resource_max;
  const tiles = state.tiles.map((t) => {
    const max = limits[t.tileType];
    return max === undefined ? t : { ...t, resourceAmount: Math.floor(max / 5) };
  });
  return hintList({ ...state, tiles }, (key) => key).some((h) => h.key === 'hint_harvester_low_regolith');
}

describe('onboarding hint parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed shows the same hints',
    ({ seed, steps }) => {
      replaySols(seed, steps, debug, (state, before) => ({
        ...hangarState(state, before),
        finds: state.tiles
          .filter((t) => t.eventType !== null || t.isDeepScanned)
          .sort((a, b) => a.q - b.q || a.r - b.r)
          .map((t) => [t.q, t.r, t.eventType, t.isDeepScanned]),
        hints: hintList(state, (key) => `⟦${key}⟧`).map((h) => [h.key, h.textKey, h.textParams, h.targetUrl]),
        lowRegolith: warnsWithDepletedTiles(state),
      }));
    },
    60_000,
  );
});

describe('activeHint', () => {
  it('is the first active hint the player has not dismissed', () => {
    const run = golden.runs[0];
    if (!run) throw new Error('no run');
    replaySols(run.seed, run.steps.slice(0, 1), debug, (state, before) => {
      const t = (key: string) => key;
      const [first, second] = hintList(state, t);
      expect(activeHint(state, t, [])).toEqual(first ?? null);
      if (first) expect(activeHint(state, t, [first.key])).toEqual(second ?? null);
      // A danger seen in an earlier run keeps its hint in this one.
      const keysOf = (seen: boolean) => hintList(state, t, seen).map((h) => h.key);
      expect(keysOf(false)).not.toContain('hint_encounter');
      expect(keysOf(true)).toContain('hint_encounter');
      return {
        ...hangarState(state, before),
        finds: state.tiles
          .filter((tile) => tile.eventType !== null || tile.isDeepScanned)
          .sort((a, b) => a.q - b.q || a.r - b.r)
          .map((tile) => [tile.q, tile.r, tile.eventType, tile.isDeepScanned]),
        hints: hintList(state, (key) => `⟦${key}⟧`).map((h) => [h.key, h.textKey, h.textParams, h.targetUrl]),
        lowRegolith: warnsWithDepletedTiles(state),
      };
    });
  });
});
