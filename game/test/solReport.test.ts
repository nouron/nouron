import { describe, it } from 'vitest';
import { solReport } from '../src/rules/solReport.ts';
import type { GameState } from '../src/state.ts';
import golden from './golden/sol-report.json' with { type: 'json' };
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

/** Records a text as its language key and parameters, like the translator of the recorder. */
const keys = (key: string, params: Record<string, string | number> = {}): string =>
  Object.keys(params).length === 0 ? `⟦${key}⟧` : `⟦${key}|${JSON.stringify(params)}⟧`;

/** PHP reads the missions of a Sol without ORDER BY, so the order of the event lines is not defined. */
function sortEvents<T extends { groups: { key: string; lines: unknown[] }[] }>(report: T): T {
  report.groups.find((g) => g.key === 'events')?.lines.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  return report;
}

describe('Sol report parity with PHP', () => {
  it.each(golden.runs)(
    'seed $seed reports identically',
    ({ seed, steps }) => {
      replaySols(
        seed,
        steps,
        debug,
        (state, before) => ({
          ...hangarState(state, before),
          finds: state.tiles
            .filter((t) => t.eventType !== null || t.isDeepScanned)
            .sort((a, b) => a.q - b.q || a.r - b.r)
            .map((t) => [t.q, t.r, t.eventType, t.isDeepScanned]),
          ...(state.tick > before.tick ? { report: sortEvents(solReport(before, state, keys)) } : {}),
        }),
        (expected) => {
          const { report } = expected as { report?: Parameters<typeof sortEvents>[0] };
          if (report) sortEvents(report);
        },
      );
    },
    60_000,
  );
});
