// Port of CharacterCodexService. The codex belongs to the player and outlives the run: the run only
// counts what it unlocked, the account layer adds the runs up.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';

export function unlockCodex(state: GameState, character: string): void {
  state.cantina.codex[character] = (state.cantina.codex[character] ?? 0) + 1;
}

/** Entries per character this run has unlocked, capped at the size of the codex. */
export function codexEntries(state: GameState): Record<string, number> {
  const max = config.game.character_codex.entries_per_character;
  return Object.fromEntries(Object.entries(state.cantina.codex).map(([slug, n]) => [slug, Math.min(max, n)]));
}
