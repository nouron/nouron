// What the player's answers to Nexus do afterwards (T71). Nothing is stored: the events of the answers decide.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';

export type RequestKind = 'relay' | 'delivery' | 'supply';
interface Effect {
  favour: boolean;
  /** Sols since the answer. */
  age: number;
}

/** The request Nexus waits for, with the Sols left to answer it. */
export function openRequest(state: GameState): { kind: RequestKind; solsLeft: number } | null {
  const last = state.events.filter((e) => e.event.startsWith('run.nexus_request')).at(-1);
  if (last?.event !== 'run.nexus_request') return null;
  return { kind: last.params.kind, solsLeft: last.tick + config.game.nexus_requests.answer_sols - state.tick };
}

const ANSWERS = ['run.nexus_request_accepted', 'run.nexus_request_refused', 'run.nexus_request_lapsed'];

/** The last answer to this kind of request, or null if there was none. */
function lastAnswer(state: Pick<GameState, 'events' | 'tick'>, kind: RequestKind): Effect | null {
  const last = state.events
    .filter((e) => ANSWERS.includes(e.event) && (e.params as { kind?: string } | undefined)?.kind === kind)
    .at(-1);
  return last ? { favour: last.event === 'run.nexus_request_accepted', age: state.tick - last.tick } : null;
}

/** For orders of the current Sol: whether Nexus favours the colony, holds a refusal against it, or neither (null). */
export function nexusFavour(state: GameState, kind: RequestKind): boolean | null {
  const last = lastAnswer(state, kind);
  return last && last.age < config.game.nexus_requests.effect_sols ? last.favour : null;
}

/** Sols the effect of an answer still runs, 0 without one. */
export function favourSolsLeft(state: GameState, kind: RequestKind): number {
  const last = lastAnswer(state, kind);
  return last ? Math.max(0, config.game.nexus_requests.effect_sols - last.age) : 0;
}

/** Multiplies the relay fee. It is paid at the Sol change, so the first Sol after the answer is the first one to count. */
export function relayFactor(state: GameState): number {
  const last = lastAnswer(state, 'relay');
  const { effect_sols: sols, relay_factor: factor } = config.game.nexus_requests;
  if (!last || last.age < 1 || last.age > sols) return 1;
  return last.favour ? factor : 0;
}

/** Sols until an order arrives. */
export function nexusDelivery(state: GameState, sols: number): number {
  const favour = nexusFavour(state, 'delivery');
  if (favour === null) return sols;
  return favour ? Math.min(1, sols) : sols + config.game.nexus_requests.extra_delivery_sols;
}

/** Nexus prices after a refusal. */
export const nexusPrice = (state: GameState, price: number): number =>
  nexusFavour(state, 'supply') === false
    ? Math.round((price * (100 + config.game.nexus_requests.surcharge_percent)) / 100)
    : price;

/** What the player decided for or against Nexus: the colonists remember it from the next Sol until the run ends. */
export function nexusTrust(state: Pick<GameState, 'trustEvents' | 'events' | 'tick'>): number {
  const { trust_accepted: accepted, trust_refused: refused } = config.game.nexus_requests;
  const ships = state.trustEvents.filter((e) => e.type === 'nexus_credit' && e.tick <= state.tick).length;
  const count = (event: string) => state.events.filter((e) => e.event === event && e.tick < state.tick).length;
  return (
    0 +
    ships * config.game.trust.nexus_credit +
    count('run.nexus_request_accepted') * accepted +
    count('run.nexus_request_refused') * refused
  );
}
