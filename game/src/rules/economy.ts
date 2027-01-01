// Supply and building costs.
import { buildingById, config, researches } from '../data.ts';
import type { GameState } from '../state.ts';
import { COMMAND_CENTER, FOCUS_BUILDINGS, HARVESTER, HOUSING } from './ids.ts';

export type Building = GameState['buildings'][number];

/** The PHP game stores floats with 14 significant digits; without this, decay never quite reaches zero. */
export const statusValue = (value: number): number => Number(value.toPrecision(14));

export const levelOf = (state: GameState, buildingId: number): number =>
  state.buildings.filter((b) => b.buildingId === buildingId).reduce((sum, b) => sum + b.level, 0);

/** Condition used up on level 1: the building stays, but yields nothing and takes no upgrade until it is repaired (owner 2026-12-29). */
export const isBroken = (b: Building): boolean => b.level === 1 && b.statusPoints <= 0;

/** Levels that work: a broken building counts as missing for what it does. */
export const workingLevel = (state: GameState, buildingId: number): number =>
  state.buildings.reduce((sum, b) => sum + (b.buildingId === buildingId && !isBroken(b) ? b.level : 0), 0);

/** Whether the building stands and is broken; one that was never built is not. */
export const standsBroken = (state: GameState, buildingId: number): boolean =>
  state.buildings.some((b) => b.buildingId === buildingId && isBroken(b));

export function supplyCap(state: GameState): number {
  if (levelOf(state, COMMAND_CENTER) <= 0) return 0;
  const { commandCenter, housingComplex } = config.buildings;
  const cap = commandCenter.supply_cap + levelOf(state, HOUSING) * housingComplex.supply_cap;
  return Math.min(cap, config.game.supply.cap_max);
}

/** A building placed on level 0 already reserves the workplaces of its first level. */
export const reservesFirstLevel = (b: Building): boolean => b.level === 0 && b.tileX !== null;

export function workplaces(state: GameState): number {
  return state.buildings.reduce((sum, b) => {
    const levels = reservesFirstLevel(b) ? 1 : b.level;
    return sum + levels * buildingById(b.buildingId).supplyCost;
  }, 0);
}

const knowledgeSupply = (state: GameState): number =>
  state.knowledge.reduce(
    (sum, k) => sum + k.level * (researches.find((r) => r.id === k.researchId)?.supplyCost ?? 0),
    0,
  );

export const freeSupply = (state: GameState): number =>
  state.resources.supply - workplaces(state) - knowledgeSupply(state);

export const buildingConfig = (buildingId: number) =>
  Object.values<{ id: number; build_cost?: Partial<Record<string, number>> }>(config.buildings).find(
    (b) => b.id === buildingId,
  );

export function levelupRegolith(buildingId: number, targetLevel: number): number {
  if (buildingId === HARVESTER) return 0;
  if (buildingId === COMMAND_CENTER) return targetLevel * config.buildings.commandCenter.cc_upgrade_regolith_per_level;
  return config.game.build.levelup_regolith_flat;
}

export function levelupAp(buildingId: number, targetLevel: number): number {
  const { levelup_ap_step: step, focus_building_ap: focus } = config.game.build;
  if (FOCUS_BUILDINGS.has(buildingId)) return focus.first + focus.step * (targetLevel - 1);
  const base = buildingById(buildingId).apForLevelup;
  if (buildingId !== COMMAND_CENTER) return base + step * (targetLevel - 1);
  const byLevel: Partial<Record<string, number>> = config.buildings.commandCenter.cc_upgrade_ap_by_level;
  return byLevel[String(targetLevel)] ?? base;
}

/** Erecting a building also pays the Regolith of its first level up front. */
export function placementCost(buildingId: number): { regolith: number; compounds: number } {
  if (buildingId === HARVESTER) return { regolith: 0, compounds: 0 };
  const cost = buildingConfig(buildingId)?.build_cost ?? {};
  return { regolith: (cost['3'] ?? 0) + levelupRegolith(buildingId, 1), compounds: cost['4'] ?? 0 };
}

export function repairStep(b: Building): { sp: number; regolith: number } {
  const perClick = Math.max(1, config.game.repair.sp_per_click);
  const missing = buildingById(b.buildingId).maxStatusPoints - b.statusPoints;
  const sp = missing > 0 ? Math.min(perClick, missing) : perClick;
  const exempt = b.buildingId === COMMAND_CENTER || b.buildingId === HARVESTER;
  return { sp, regolith: exempt ? 0 : Math.ceil(sp) * Math.max(0, config.game.repair.regolith_per_sp) };
}
