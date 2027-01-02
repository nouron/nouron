// Action points: how many a Sol gives.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';

export const advisorId = (key: keyof typeof config.advisors): number => config.advisors[key].id;

const byRank = (values: Record<string, number>, rank: number): number | undefined => values[String(rank)];

function trustAp(trust: number): number {
  return config.game.trust.bands.reduce((ap, band) => (trust >= band.min ? band.ap : ap), 0);
}

/** A sanctioned advisor is away until the Sol named in the lock (Nexus checkpoint). */
export function isLocked(state: GameState, advisor: { lockedUntilTick: number | null }): boolean {
  return advisor.lockedUntilTick !== null && state.tick < advisor.lockedUntilTick;
}

export function apTotal(state: GameState): number {
  const advisors = state.advisors
    .filter((a) => !isLocked(state, a))
    .reduce((sum, a) => sum + (byRank(config.game.advisor.ap_per_rank, a.rank) ?? 1), 0);
  const plague = state.plague && state.plague.untilTick >= state.tick ? state.plague.apReduction : 0;
  return Math.max(0, config.game.ap.base + advisors + trustAp(state.resources.trust) - plague);
}

export function apAvailable(state: GameState): number {
  const used = state.apUsed.tick === state.tick ? state.apUsed.amount : 0;
  return Math.max(0, apTotal(state) - used);
}

export function spendAp(state: GameState, amount: number): void {
  const used = state.apUsed.tick === state.tick ? state.apUsed.amount : 0;
  state.apUsed = { tick: state.tick, amount: used + amount };
}

/** The specialist advisor raises the per-Sol cap of their field. */
export function capBonus(state: GameState, key: keyof typeof config.advisors): number {
  const advisor = state.advisors.find((a) => a.personellId === advisorId(key));
  if (!advisor || isLocked(state, advisor)) return 0;
  return byRank(config.game.advisor.cap_bonus_per_rank, advisor.rank) ?? 0;
}

/** A per-Sol cap for the screen. A specialist dismissed mid-Sol lowers the cap below what is already in: show 4/4, not 4/1. */
export function capView(cap: number, spent: number) {
  return { cap: Math.max(cap, spent), spent, remaining: Math.max(0, cap - spent) };
}
