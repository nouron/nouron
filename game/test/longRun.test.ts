// Many Sols in a row, one line per Sol, frozen in test/snapshots/long-run-*.snap. Guards amounts and the order
// of the effects inside a Sol across a whole run. After a deliberate change: `-u`, then review the diff.
import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { BAR, COMMAND_CENTER, HANGAR, SCIENCELAB, UPLINK_STATION } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire, openTask } from './stateHelpers.ts';

const line = (s: GameState, from: number) =>
  JSON.stringify({
    tick: s.tick,
    res: s.resources,
    debt: s.run.nexusDebt,
    run: [s.run.status, s.run.phase, s.run.failReason, s.run.score],
    hunger: [s.hunger.streak, s.hunger.unfed, s.hunger.need],
    buildings: s.buildings.map((b) => [
      b.buildingId,
      b.level,
      Math.round(b.statusPoints * 100) / 100,
      b.outageUntilTick,
    ]),
    knowledge: s.knowledge.map((k) => [k.researchId, k.level, Math.round(k.statusPoints * 100) / 100]),
    advisors: s.advisors.map((a) => [a.personellId, a.rank, a.activeTicks, a.lockedUntilTick]),
    objectives: s.run.objectives.map((o) => [o.taskKey, o.current, o.best, o.completedAt]),
    deposits: s.tiles.filter((t) => t.resourceAmount !== null).map((t) => t.resourceAmount),
    plague: s.plague,
    events: s.events.slice(from).map((e) => e.event),
    trust: s.trustEvents.filter((e) => e.tick >= s.tick).map((e) => e.type),
  });

function play(state: GameState, sols: number, actions: Record<number, Action[]> = {}): string {
  const log: string[] = [];
  let current = state;
  for (let sol = 0; sol < sols && current.run.status === 'active'; sol++) {
    const from = current.events.length;
    for (const action of [...(actions[sol] ?? []), { type: 'endSol' } as const]) {
      const result = act(current, action);
      if (result.ok) current = result.state;
      else log.push(JSON.stringify({ refused: action.type, error: result.error }));
    }
    log.push(line(current, from));
  }
  return log.join('\n') + '\n';
}

/** Grown: all path buildings on their tiles, harvester on regolith, three advisors. */
function grown(seed: bigint): GameState {
  const state = newRun(seed);
  build(state, COMMAND_CENTER, 4);
  for (const [id, q, r] of [
    [41, 1, 0],
    [BAR, 0, 1],
    [HANGAR, -1, 1],
    [SCIENCELAB, -1, 0],
    [UPLINK_STATION, 0, -1],
  ] as const) {
    build(state, id, 2);
    Object.assign(state.buildings.find((b) => b.buildingId === id) ?? {}, { tileX: q, tileY: r });
  }
  const regolith = state.tiles.find((t) => t.tileType.startsWith('regolith_'));
  const harvester = state.buildings.find((b) => b.buildingId === 27);
  if (regolith && harvester) Object.assign(harvester, { tileX: regolith.q, tileY: regolith.r, placedAtTick: 0 });
  for (const advisor of Object.values(config.advisors)) hire(state, advisor.id, 1);
  state.knowledge.push({ researchId: config.knowledge.agronomy.id, level: 2, apSpent: 0, statusPoints: 20 });
  state.knowledge.push({ researchId: config.knowledge.health.id, level: 1, apSpent: 0, statusPoints: 3 });
  Object.assign(state.resources, { credits: 3000, regolith: 300, compounds: 60, organics: 60 });
  return state;
}

describe('a whole run, Sol by Sol', () => {
  it('a neglected colony: nothing done but ending the Sol', async () => {
    await expect(play(newRun(3n), 101)).toMatchFileSnapshot('./snapshots/long-run-idle.snap');
  });

  it.each([1n, 2n, 5n])('a grown colony, seed %s', async (seed) => {
    const state = grown(seed);
    const id = config.knowledge.cartography.id;
    const actions: Record<number, Action[]> = {
      0: [{ type: 'stipend', tier: 'small' }],
      1: [{ type: 'research', id, order: 'add', ap: 3 }],
      2: [{ type: 'repair', buildingId: 28, instanceId: 1 }],
      5: [{ type: 'invest', buildingId: COMMAND_CENTER, instanceId: 1, ap: 5 }],
      6: [{ type: 'importCompounds', amount: 10 }],
      8: [{ type: 'dispatch', bay: 0, missionKey: 'mission_courier_run', difficulty: 'normal' }],
    };
    await expect(play(state, 60, actions)).toMatchFileSnapshot(`./snapshots/long-run-grown-${String(seed)}.snap`);
  });

  it('phase 2 with Nexus tasks up to the deadline', async () => {
    const state = grown(4n);
    state.tick = 30;
    state.run.phase = 2;
    state.run.phase2StartTick = 30;
    openTask(state, 'task_nexus_delivery', 6);
    openTask(state, 'task_nexus_repayment', 8);
    openTask(state, 'task_self_sufficiency', 35);
    const actions: Record<number, Action[]> = {};
    for (let sol = 0; sol < 80; sol += 12) actions[sol] = [{ type: 'deliver' }, { type: 'repay' }];
    await expect(play(state, 80, actions)).toMatchFileSnapshot('./snapshots/long-run-phase2.snap');
  });
});
