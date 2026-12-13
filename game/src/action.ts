import type { GameState } from './state.ts';

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: string };

/**
 * All or nothing, like the DB transactions of the PHP game: the handler works on a copy and throws to
 * abort. The error message is the key the UI translates.
 */
export function transact<A extends { type: string }>(
  state: GameState,
  action: A,
  handler: (draft: GameState, action: A) => void,
): ActionResult {
  const draft = structuredClone(state);
  try {
    handler(draft, action);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  draft.actions.push({ tick: state.tick, action: structuredClone(action) });
  return { ok: true, state: draft };
}
