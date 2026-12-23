// Mission families: training and the yield factor.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import type { GameState } from '../state.ts';
import { apAvailable, capBonus, spendAp } from './ap.ts';
import { levelOf } from './economy.ts';
import { HANGAR } from './ids.ts';
import { dailySpent, recordDaily } from './knowledge.ts';

type Family = keyof typeof config.path_depth.families;

function fail(code: string): never {
  throw new RuleError(code);
}

/** Highest level a family can be trained to with this hangar. */
export function trainingCap(hangar: number): number {
  const gates: Record<string, number> = config.path_depth.building_gate;
  return Math.max(0, ...Object.entries(gates).map(([level, required]) => (hangar >= required ? Number(level) : 0)));
}

/** What a trained family adds to the amounts of its missions. */
export function yieldFactor(state: GameState, missionKey: string): number {
  const family = Object.entries(config.path_depth.families).find(([, missions]) => missions.includes(missionKey))?.[0];
  const level = state.training.find((t) => t.family === family)?.level ?? 0;
  return 1.0 + config.path_depth.yield_per_level * level;
}

export function train(state: GameState, family: string, ap: number): void {
  const rules = config.path_depth;
  if (!Number.isInteger(ap) || ap < 1) fail('invalid_ap');
  if (!(family in rules.families)) fail('unknown_entity');
  const row = state.training.find((t) => t.family === family) ?? { family, level: 0, apSpent: 0 };
  const hangar = levelOf(state, HANGAR);
  if (hangar < rules.family_unlock_hangar_level[family as Family]) fail('training_locked');
  if (row.level >= rules.max_level) fail('max_level');
  if (row.level >= trainingCap(hangar)) fail('building_level_cap');

  const needed: Partial<Record<string, number>> = rules.levelup_ap.mission_family;
  const need = needed[String(row.level + 1)] ?? 0;
  const points = Math.min(ap, need - row.apSpent);
  const key = `training:${family}`;
  if (dailySpent(state, key) + Math.max(1, points) > rules.training_ap_cap_per_sol.base + capBonus(state, 'pilot')) {
    fail('training_ap_cap');
  }
  if (points < 1 || apAvailable(state) < points) fail('insufficient_ap');

  spendAp(state, points);
  recordDaily(state, key, points);
  if (!state.training.includes(row)) state.training.push(row);
  row.apSpent += points;
  if (row.apSpent >= need) {
    row.level += 1;
    row.apSpent = 0;
  }
  state.events.push({
    tick: state.tick,
    event: 'colony.pathdepth_invested',
    area: 'colony',
    params: { kind: 'family', key: family, ap_spend: points, level: row.level, leveled_up: row.apSpent === 0 },
  });
}
