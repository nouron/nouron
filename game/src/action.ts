import type { GameState } from './state.ts';

export type ActionResult<R = undefined> = { ok: true; state: GameState; info: R } | { ok: false; error: string };

/** A rule said no. The code is the key the UI translates; anything else thrown is a bug. */
export class RuleError extends Error {}

/**
 * All or nothing, like the DB transactions of the PHP game: the handler works on a copy and throws to
 * abort. The error message is the key the UI translates.
 */
export function transact<A extends { type: string }, R = undefined>(
  state: GameState,
  action: A,
  handler: (draft: GameState, action: A) => R,
): ActionResult<R> {
  const draft = structuredClone(state);
  let info: R;
  try {
    info = handler(draft, action);
  } catch (error) {
    if (error instanceof RuleError) return { ok: false, error: error.message };
    throw error;
  }
  draft.actions.push({ tick: state.tick, action: structuredClone(action) });
  return { ok: true, state: draft, info };
}
