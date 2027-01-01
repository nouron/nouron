// Nexus asks for something that hits the colonists (owner 2027-01-01, T71). A yes costs Trust and brings a favour,
// a no brings some Trust and a drawback. The events store everything, as for the home channel.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { channelOpen } from './homeChannel.ts';
import type { RequestKind } from './nexusEffects.ts';

const KINDS: readonly RequestKind[] = config.game.nexus_requests.kinds;

/** The request Nexus waits for, with the Sols left to answer it. */
export function openRequest(state: GameState): { kind: RequestKind; solsLeft: number } | null {
  const last = state.events.filter((e) => e.event.startsWith('run.nexus_request')).at(-1);
  if (last?.event !== 'run.nexus_request') return null;
  return { kind: last.params.kind, solsLeft: last.tick + config.game.nexus_requests.answer_sols - state.tick };
}

/** Sol change: an unanswered request lapses, a planned one is asked. */
export function nexusRequests(state: GameState): void {
  const open = openRequest(state);
  if (open && open.solsLeft < 1) record(state, 'run.nexus_request_lapsed', { kind: open.kind });
  const index = config.game.nexus_requests.ticks.indexOf(state.tick);
  if (index < 0 || state.run.phase !== 2) return;
  const start = index + Number(BigInt(state.seed) % BigInt(KINDS.length));
  // A line the colonists have right now would make both answers pointless.
  const kinds = [0, 1].map((i) => KINDS[(start + i) % KINDS.length] as RequestKind);
  const kind = kinds.find((k) => k !== 'relay' || !channelOpen(state));
  if (kind) record(state, 'run.nexus_request', { kind });
}

export function answerRequest(state: GameState, accept: boolean): void {
  const open = openRequest(state);
  if (!open) throw new RuleError('no_request');
  record(state, accept ? 'run.nexus_request_accepted' : 'run.nexus_request_refused', { kind: open.kind });
  if (!accept || open.kind !== 'supply') return;
  const { compounds, organics } = config.game.nexus_requests.drop;
  state.resources.compounds += compounds;
  state.resources.organics += organics;
}
