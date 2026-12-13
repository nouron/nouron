// Shared by the replay tests: the recorders' debug steps and the state shape they record.
import type { Action } from '../src/rules/actions.ts';
import { apAvailable } from '../src/rules/ap.ts';
import { statusValue } from '../src/rules/economy.ts';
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
    events: state.events.slice(before.events.length).map((e) => e.event),
    trustEvents: state.trustEvents.slice(before.trustEvents.length).map((e) => [e.tick, e.type]),
  };
}
