import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { newRun } from '../src/rules/newRun.ts';
import { deliver, repay } from '../src/rules/nexus.ts';
import { nexusCheckpoint, score, updateObjectives } from '../src/rules/objectives.ts';
import type { GameState } from '../src/state.ts';
import golden from './golden/phase2.json' with { type: 'json' };

function refusal(run: () => void): string | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof RuleError) return error.message;
    throw error;
  }
}

function build(situation: (typeof golden)[number]): GameState {
  const state = newRun(BigInt(situation.seed));
  const [building] = state.buildings;
  if (!building) throw new Error('no start buildings');
  state.tick = situation.tick;
  Object.assign(state.run, {
    phase: 2,
    phase2StartTick: situation.phase2StartTick,
    nexusDebt: situation.nexusDebt,
    objectives: structuredClone(situation.objectives),
  });
  const { credits, trust, organics, regolith, compounds, supply } = situation;
  Object.assign(state.resources, { credits, trust, organics, regolith, compounds, supply });
  state.hunger = { streak: situation.hunger, unfed: 0, need: 0 };
  state.buildings = situation.buildings.map((b) => ({ ...building, ...b }));
  state.knowledge = situation.knowledge.map((k) => ({ ...k, apSpent: 0, statusPoints: 20 }));
  state.advisors = situation.advisors.map((a) => ({ ...a, activeTicks: 0 }));
  state.events = situation.past.map((p) => ({ ...p, area: 'colony' }));
  return state;
}

describe('phase 2 parity with PHP', () => {
  it('judges 400 random situations like PHP', () => {
    golden.forEach((situation, index) => {
      const state = build(situation);
      updateObjectives(state);
      const objectives = state.run.objectives.map((o) => [o.taskKey, o.current, o.streak, o.best, o.completedAt]);
      nexusCheckpoint(state);
      const actual = {
        objectives,
        events: state.events.filter((e) => e.area === 'run').map((e) => e.event),
        locks: [...state.advisors].sort((a, b) => a.personellId - b.personellId).map((a) => a.lockedUntilTick),
        score: score(state),
        repay: refusal(() => {
          repay(state);
        }),
        deliver: refusal(() => {
          deliver(state);
        }),
        after: [
          state.resources.credits,
          state.run.nexusDebt,
          state.resources.regolith,
          state.resources.compounds,
          state.resources.organics,
        ],
      };
      expect(actual, `case ${index}`).toEqual(situation.expected);
    });
  });
});
