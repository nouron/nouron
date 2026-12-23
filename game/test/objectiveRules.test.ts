import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import type { GameEvent } from '../src/events.ts';
import { codexEntries, unlockCodex } from '../src/rules/codex.ts';
import { nexusCheckpoint, score, updateObjectives } from '../src/rules/objectives.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { hire, openTask } from './stateHelpers.ts';

const tasks = config.game.run.tasks;
const fresh = () => {
  const state = newRun(7n);
  state.tick = 20;
  return state;
};
const objective = (state: GameState, key: string) => state.run.objectives.find((o) => o.taskKey === key);
const run = (state: GameState, key: string, target = 99) => {
  openTask(state, key, target);
  updateObjectives(state);
  return objective(state, key);
};

describe('counting tasks', () => {
  it('senior advisors adds the ranks of everyone hired', () => {
    const state = fresh();
    hire(state, config.advisors.engineer.id, 2);
    hire(state, config.advisors.scientist.id, 3);
    expect(run(state, 'task_senior_advisors')?.current).toBe(5);
  });

  it('research lead sums the knowledge levels, breadth leaves the excluded ones out', () => {
    const state = fresh();
    state.knowledge.push(
      { researchId: config.knowledge.cartography.id, level: 2, apSpent: 0, statusPoints: 20 },
      { researchId: config.knowledge.geology.id, level: 3, apSpent: 0, statusPoints: 20 },
    );
    expect(run(state, 'task_research_lead')?.current).toBe(5);
    expect(run(state, 'task_research_breadth')?.current).toBe(2);
  });

  it('engineering output adds the levels of all buildings', () => {
    const state = fresh();
    expect(run(state, 'task_engineering_output')?.current).toBe(state.buildings.reduce((n, b) => n + b.level, 0));
  });

  it('counts deliveries and repayments from the log', () => {
    const state = fresh();
    state.events.push(
      { tick: 1, event: 'colony.nexus_delivery', area: 'colony' } as GameEvent,
      { tick: 2, event: 'colony.nexus_delivery', area: 'colony' } as GameEvent,
      { tick: 2, event: 'colony.nexus_repayment', area: 'colony' } as GameEvent,
    );
    expect(run(state, 'task_nexus_delivery')?.current).toBe(2);
    expect(run(state, 'task_nexus_repayment')?.current).toBe(1);
  });

  it('trade volume counts sold Corvan items', () => {
    const state = fresh();
    state.merchant.visits.push({
      tickStart: 1,
      tickEnd: 2,
      visited: true,
      items: [
        { type: 'repair_kit', cost: 1, sold: true },
        { type: 'ap_flex', cost: 1, sold: false },
      ],
    });
    expect(run(state, 'task_trade_volume')?.current).toBe(1);
  });

  it('cantina circle adds the closest relationships up to the level cap', () => {
    const state = fresh();
    const { level, count } = tasks.task_cantina_circle;
    for (let i = 0; i < count + 2; i++) state.cantina.relationships.push({ character: `c${i}`, level: 5, apSpent: 0 });
    expect(run(state, 'task_cantina_circle')?.current).toBe(count * level);
  });

  it('expedition coverage counts successful missions of the minimum difficulty and above, variety counts kinds', () => {
    const state = fresh();
    const mission = (key: string, difficulty: string, succeeded: boolean) =>
      ({ key, difficulty, succeeded, state: 'done' }) as unknown as GameState['missions'][number];
    state.missions.push(
      mission('a', 'easy', true),
      mission('a', 'hard', true),
      mission('b', 'hard', true),
      mission('c', 'hard', false),
    );
    expect(run(state, 'task_expedition_coverage')?.current).toBe(2);
    expect(run(state, 'task_mission_variety')?.current).toBe(2);
  });

  it('completes at the target and then stops being updated', () => {
    const state = fresh();
    const done = run(state, 'task_senior_advisors', 1);
    expect(done?.completedAt).toBeNull();
    hire(state, config.advisors.engineer.id, 1);
    updateObjectives(state);
    expect(done).toMatchObject({ current: 1, completedAt: 20 });
    hire(state, config.advisors.scientist.id, 3);
    state.tick = 30;
    updateObjectives(state);
    expect(done).toMatchObject({ current: 1, completedAt: 20 });
  });
});

describe('streak tasks', () => {
  it('credit reserve counts Sols in a row above the threshold and starts over below it', () => {
    const state = fresh();
    state.resources.credits = tasks.task_credit_reserve.threshold;
    const o = run(state, 'task_credit_reserve');
    updateObjectives(state);
    expect(o).toMatchObject({ streak: 2, best: 2, current: 2 });
    state.resources.credits = 0;
    updateObjectives(state);
    expect(o).toMatchObject({ streak: 0, best: 2, current: 0 });
  });

  it('prosperity needs the trust band, self sufficiency needs food and no hunger', () => {
    const state = fresh();
    const bands = config.game.trust.bands;
    const min = bands.find((b) => b.key === tasks.task_colony_prosperity.min_band)?.min ?? 0;
    state.resources.trust = min;
    expect(run(state, 'task_colony_prosperity')?.streak).toBe(1);
    state.resources.trust = min - 1;
    updateObjectives(state);
    expect(objective(state, 'task_colony_prosperity')?.streak).toBe(0);
    state.hunger.streak = 1;
    expect(run(state, 'task_self_sufficiency')?.streak).toBe(0);
  });
});

describe('Nexus checkpoints', () => {
  const checkpoints = config.game.run.nexus_checkpoints;
  const at = (state: GameState, after: number) => {
    state.run.phase2StartTick = 10;
    state.tick = 10 + after;
    nexusCheckpoint(state);
  };

  it('does nothing between the checkpoints', () => {
    const state = fresh();
    at(state, 7);
    expect(state.events.filter((e) => e.area === 'run')).toEqual([]);
  });

  it('warns when the ladder of requirements is not met, only once', () => {
    const state = fresh();
    openTask(state, 'task_senior_advisors', 10);
    at(state, 30);
    expect(state.events.map((e) => e.event)).toContain(checkpoints[30].event);
    const count = state.events.length;
    at(state, 30);
    expect(state.events).toHaveLength(count);
  });

  it('is silent when a task reached the required share', () => {
    const state = fresh();
    openTask(state, 'task_senior_advisors', 10);
    const [task] = state.run.objectives;
    if (task) task.current = 6;
    at(state, 30);
    expect(state.events.map((e) => e.event)).not.toContain(checkpoints[30].event);
  });

  it('every requirement needs a task of its own', () => {
    const state = fresh();
    openTask(state, 'task_senior_advisors', 10);
    openTask(state, 'task_research_lead', 10);
    for (const o of state.run.objectives) o.current = 8;
    at(state, 50);
    expect(state.events.map((e) => e.event)).not.toContain(checkpoints[50].event);
    state.run.objectives.pop();
    at(state, 50);
    expect(state.events.map((e) => e.event)).toContain(checkpoints[50].event);
  });
});

describe('score', () => {
  it('is zero for a lost run', () => {
    const state = fresh();
    state.run.status = 'failed';
    expect(score(state)).toBe(0);
  });

  it('adds completed tasks, Sols left, a tenth of the Credits and the trust', () => {
    const state = fresh();
    state.tick = 40;
    state.resources.credits = 1234;
    state.resources.trust = 50;
    openTask(state, 'task_senior_advisors', 1);
    const [task] = state.run.objectives;
    if (task) task.completedAt = 30;
    expect(score(state)).toBe(1000 + (config.game.run.tick_limit - 40) * 10 + 123 + 250);
  });

  it('is never negative', () => {
    const state = fresh();
    state.tick = 10_000;
    state.resources.credits = 0;
    state.resources.trust = 0;
    expect(score(state)).toBe(0);
  });
});

describe('character codex', () => {
  it('counts unlocks per character and caps the entries a character can show', () => {
    const state = fresh();
    const max = config.game.character_codex.entries_per_character;
    for (let i = 0; i < max + 3; i++) unlockCodex(state, 'smuggler');
    unlockCodex(state, 'doctor');
    expect(state.cantina.codex['smuggler']).toBe(max + 3);
    expect(codexEntries(state)).toEqual({ smuggler: max, doctor: 1 });
  });
});
