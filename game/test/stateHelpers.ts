import type { GameState } from '../src/state.ts';

/** Puts a building of the given level on the colony, or sets the level of the one that stands. */
export function build(state: GameState, buildingId: number, level: number): void {
  const existing = state.buildings.find((b) => b.buildingId === buildingId);
  if (existing) {
    existing.level = level;
    return;
  }
  state.buildings.push({
    buildingId,
    instanceId: 1,
    level,
    statusPoints: 20,
    apSpent: 0,
    tileX: null,
    tileY: null,
    pendingUntilTick: null,
    placedAtTick: 0,
    outageUntilTick: null,
    apCapTick: null,
    apCapSpent: 0,
  });
}

/** Hires an advisor of the given personell id at a rank. */
export function hire(state: GameState, personellId: number, rank: number, lockedUntilTick: number | null = null): void {
  state.advisors.push({ personellId, rank, activeTicks: 0, lockedUntilTick });
}

/** An open objective of a task, as the run draws it. */
export function openTask(state: GameState, taskKey: string, target: number): void {
  state.run.objectives.push({ taskKey, target, current: 0, streak: 0, best: 0, completedAt: null });
}
