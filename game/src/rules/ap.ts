// Port of AdvisorService AP calculation.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';

export const advisorId = (key: keyof typeof config.advisors): number => config.advisors[key].id;

const byRank = (values: Record<string, number>, rank: number): number | undefined => values[String(rank)];

function trustAp(trust: number): number {
  return config.game.trust.bands.reduce((ap, band) => (trust >= band.min ? band.ap : ap), 0);
}

export function apTotal(state: GameState): number {
  // ponytail: a once-locked advisor never counts again, as in PHP (AdvisorService::getApBreakdown).
  const advisors = state.advisors
    .filter((a) => a.lockedUntilTick === null)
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
  // Unlike the AP sum above, the field cap comes back once the lock has passed.
  if (!advisor || (advisor.lockedUntilTick ?? -1) >= state.tick) return 0;
  return byRank(config.game.advisor.cap_bonus_per_rank, advisor.rank) ?? 0;
}
