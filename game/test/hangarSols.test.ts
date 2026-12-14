import { describe, it } from 'vitest';
import { HANGAR } from '../src/rules/ids.ts';
import type { GameState } from '../src/state.ts';
import golden from './golden/hangar.json' with { type: 'json' };
import rewards from './golden/hangar-rewards.json' with { type: 'json' };
import { applyDebug, applyOverrides, type DebugStep, replaySols } from './replayHelpers.ts';

applyOverrides(golden.overrides);

/** Grants only the hangar recorder knows: ship wear and knowledge levels. */
function debug(state: GameState, step: DebugStep): GameState {
  const grant = step as { shipStatus?: number; knowledge?: number; level?: number; hangarLevel?: number };
  // Money and stocks first, then the hangar extras, as in ExportHangarGoldenTest::apply().
  const next = applyDebug(state, step);
  if (grant.hangarLevel !== undefined) {
    for (const hall of next.buildings.filter((b) => b.buildingId === HANGAR)) {
      hall.level = grant.hangarLevel;
      hall.statusPoints = 20;
    }
  }
  if (grant.shipStatus !== undefined) for (const ship of next.ships) ship.statusPoints = grant.shipStatus;
  if (grant.knowledge !== undefined && grant.level !== undefined) {
    const known = next.knowledge.find((k) => k.researchId === grant.knowledge);
    if (known) known.level = grant.level;
    else next.knowledge.push({ researchId: grant.knowledge, level: grant.level, apSpent: 0, statusPoints: 20 });
  }
  return next;
}

/** The same shape as ExportHangarGoldenTest::hangarState(), and the events with the hangar ones. */
const hangarState = (state: GameState, before: GameState) => ({
  events: state.events
    .slice(before.events.length)
    .map((e) => e.event)
    .filter((e) => !e.startsWith('merchant.')),
  ships: state.ships.map((s) => [
    s.id,
    s.shipId,
    s.bay,
    s.state,
    s.statusPoints,
    s.apSpent,
    s.deliverAtTick,
    s.pendingUntilTick,
  ]),
  missions: state.missions.map((m) => [
    m.key,
    m.bay,
    m.solDistance,
    m.difficulty,
    m.dispatchTick,
    m.recallTick,
    m.state,
    m.succeeded,
  ]),
});

describe('hangar parity with PHP', () => {
  it.each([...golden.runs, ...rewards.runs])(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, debug, hangarState);
    },
    60_000,
  );
});
