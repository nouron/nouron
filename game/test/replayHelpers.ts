import { readFileSync } from 'node:fs';
// Shared by the replay tests: the recorders' debug steps and the state shape they record.
import { expect } from 'vitest';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { advisorId, apAvailable } from '../src/rules/ap.ts';
import { statusValue } from '../src/rules/economy.ts';
import { newRun } from '../src/rules/newRun.ts';
import { economyTick } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';

// "sol" is the recorders' name for a Sol; the actions recording runs only its economy phases.
export type Grant = {
  type: 'grant';
  regolith?: number;
  compounds?: number;
  organics?: number;
  credits?: number;
  trust?: number;
  damage?: number;
};
export type DebugStep = { type: 'sol' } | Grant;
export type Step = Action | DebugStep;

/** Grants of the trade and cantina recorders: a building row and a knowledge level, set directly. */
export function applyRowGrants(state: GameState, step: DebugStep): GameState {
  const next = applyDebug(state, step);
  const grant = step as { building?: number; knowledge?: number; level?: number; rank?: number; tile?: number };
  if (grant.rank !== undefined) {
    for (const a of next.advisors) if (a.personellId === advisorId('trader')) a.rank = grant.rank;
  }
  if (grant.level === undefined) return next;
  if (grant.building !== undefined) {
    const row = next.buildings.find((b) => b.buildingId === grant.building && b.instanceId === 1);
    if (row) Object.assign(row, { level: grant.level, statusPoints: 20 });
    else {
      next.buildings.push({
        buildingId: grant.building,
        instanceId: 1,
        level: grant.level,
        statusPoints: 20,
        apSpent: 0,
        tileX: null,
        tileY: null,
        pendingUntilTick: null,
        placedAtTick: null,
        outageUntilTick: null,
        apCapTick: null,
        apCapSpent: 0,
      });
    }
    const placed = next.buildings.find((b) => b.buildingId === grant.building && b.instanceId === 1);
    if (placed && grant.tile !== undefined) Object.assign(placed, { tileX: grant.tile, tileY: grant.tile });
  }
  if (grant.knowledge !== undefined) {
    const known = next.knowledge.find((k) => k.researchId === grant.knowledge);
    if (known) known.level = grant.level;
    else next.knowledge.push({ researchId: grant.knowledge, level: grant.level, apSpent: 0, statusPoints: 20 });
  }
  return next;
}

/** "sol" and "grant" mirror the exporter. They are not game actions. */
export function applyDebug(state: GameState, step: DebugStep): GameState {
  const next = structuredClone(state);
  if (step.type === 'sol') {
    economyTick(next);
    return next;
  }
  const { regolith, compounds, organics, credits, trust, damage } = step;
  Object.assign(next.resources, JSON.parse(JSON.stringify({ regolith, compounds, organics, credits, trust })));
  if (damage) for (const b of next.buildings) b.statusPoints = statusValue(Math.max(0, b.statusPoints - damage - 0.4));
  return next;
}

/** The same shape as ExportActionsGoldenTest::snapshot(). */
export function snapshot(state: GameState, before: GameState) {
  const keys = (flag: 'isExplored' | 'isColonyZone') =>
    state.tiles
      .filter((t) => t[flag])
      .map((t) => `${t.q},${t.r}`)
      .sort();
  return {
    tick: state.tick,
    credits: state.resources.credits,
    supply: state.resources.supply,
    regolith: state.resources.regolith,
    compounds: state.resources.compounds,
    organics: state.resources.organics,
    nexusDebt: state.run.nexusDebt,
    hunger: [state.hunger.streak, state.hunger.unfed, state.hunger.need],
    deposits: state.tiles
      .filter((t) => t.resourceAmount !== null)
      .sort((a, b) => a.q - b.q || a.r - b.r)
      .map((t) => [t.q, t.r, t.resourceAmount]),
    trust: state.resources.trust,
    apAvailable: apAvailable(state),
    buildings: [...state.buildings]
      .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
      .map((b) => [
        b.buildingId,
        b.instanceId,
        b.level,
        Math.round(b.statusPoints * 1000) / 1000,
        b.apSpent,
        b.tileX,
        b.tileY,
        b.pendingUntilTick,
        b.placedAtTick,
        b.apCapTick === state.tick ? b.apCapSpent : 0,
      ]),
    advisors: [...state.advisors]
      .sort((a, b) => a.personellId - b.personellId)
      .map((a) => [a.personellId, a.rank, a.activeTicks]),
    knowledge: [...state.knowledge]
      .sort((a, b) => a.researchId - b.researchId)
      .map((k) => [k.researchId, k.level, k.apSpent, k.statusPoints]),
    explored: keys('isExplored'),
    zone: keys('isColonyZone'),
    // The older recordings leave hangar events out; hangarSols.test.ts compares them on its own.
    events: state.events
      .slice(before.events.length)
      .map((e) => e.event)
      .filter((e) => !e.startsWith('hangar.') && !e.startsWith('merchant.')),
    trustEvents: state.trustEvents.slice(before.trustEvents.length).map((e) => [e.tick, e.type]),
  };
}

/** The recorders raise odds and shorten targets; change the same knobs here (Vitest isolates each test file). */
export function applyOverrides(overrides: Record<string, unknown>): void {
  for (const [path, value] of Object.entries(overrides)) {
    const keys = path.split('.').slice(1);
    const last = keys.pop() ?? '';
    let node = config.game as unknown as Record<string, unknown>;
    for (const key of keys) node = node[key] as Record<string, unknown>;
    node[last] = value;
  }
}

/** The same shape as ExportSolGoldenTest::solState(). */
const solState = (state: GameState) => ({
  run: [state.run.status, state.run.phase, state.run.failReason],
  objectives: state.run.objectives.map((o) => [o.taskKey, o.current, o.best, o.completedAt]),
  score: state.run.score,
  locked: [...state.advisors]
    .sort((a, b) => a.personellId - b.personellId)
    .flatMap((a) => (a.lockedUntilTick === null ? [] : [[a.personellId, a.lockedUntilTick]])),
  plague: state.plague && [state.plague.untilTick, state.plague.apReduction],
  outages: [...state.buildings]
    .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
    .flatMap((b) => (b.outageUntilTick === null ? [] : [[b.buildingId, b.instanceId, b.outageUntilTick]])),
});

interface Recorded {
  step: unknown;
  result: unknown;
  state: unknown;
}

/**
 * Replays a run recorded through POST /api/v1/sol/next and compares result and state after every step.
 * `debug` handles recorder-only steps, `extra` adds state the recording has on top.
 */
export function replaySols(
  seed: string,
  steps: Recorded[],
  debug: (state: GameState, step: DebugStep) => GameState = applyDebug,
  extra: (state: GameState, before: GameState) => Record<string, unknown> = () => ({}),
  beforeStep?: (expected: unknown) => void,
): void {
  let state = newRun(BigInt(seed));
  steps.forEach(({ step, result, state: expected }, index) => {
    beforeStep?.(expected);
    const current = step as Action | DebugStep;
    const before = state;
    let actual: Record<string, unknown> = { ok: true };
    if (current.type === 'grant') {
      state = debug(state, current);
    } else {
      const outcome = act(state, current.type === 'sol' ? { type: 'endSol' } : current);
      if (outcome.ok) {
        state = outcome.state;
        actual = { ok: true, ...outcome.info };
        if (current.type !== 'research') delete actual.leveledUp;
      } else {
        actual = { ok: false, error: outcome.error };
      }
    }
    const label = `step ${index} ${JSON.stringify(step)}`;
    // An empty result: the PHP request validation refused the input before any game rule.
    if (JSON.stringify(result) === '[]') expect(actual.ok, label).toBe(false);
    else {
      // PHP answers a concern or boost without a usable knowledge choice with success and an error code.
      const recorded = result as { ok: boolean; error?: string };
      if (recorded.ok && (current.type === 'resolveConcern' || current.type === 'resolveInformation'))
        delete recorded.error;
      expect(actual, label).toEqual(recorded);
    }
    expect({ ...snapshot(state, before), ...solState(state), ...extra(state, before) }, label).toEqual(expected);
  });
}

/** Reads a big recording at run time: imported, tsc would infer a type from megabytes of JSON. */
export function readGolden(name: string) {
  return JSON.parse(readFileSync(new URL(`./golden/${name}.json`, import.meta.url), 'utf8')) as {
    overrides: Parameters<typeof applyOverrides>[0];
    runs: { seed: Parameters<typeof replaySols>[0]; steps: Parameters<typeof replaySols>[1] }[];
  };
}
