// Port of AdvisorService AP calculation. The plague malus follows with the Sol tick.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';

export const advisorId = (key: keyof typeof config.advisors): number => config.advisors[key].id;

const byRank = (values: Record<string, number>, rank: number): number | undefined => values[String(rank)];

function trustAp(trust: number): number {
  return config.game.trust.bands.reduce((ap, band) => (trust >= band.min ? band.ap : ap), 0);
}

export function apTotal(state: GameState): number {
  const advisors = state.advisors.reduce((sum, a) => sum + (byRank(config.game.advisor.ap_per_rank, a.rank) ?? 1), 0);
  return Math.max(0, config.game.ap.base + advisors + trustAp(state.resources.trust));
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
  return advisor ? (byRank(config.game.advisor.cap_bonus_per_rank, advisor.rank) ?? 0) : 0;
}
