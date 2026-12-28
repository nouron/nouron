// The wording of a cantina line. `<line>`, `<line>_2`, `<line>_3` are open from the start, `<line>_run`
// after the first finished run, `<line>_win` after the first won one. Telling only: never a bonus.
import type { Profile } from './session.ts';
import type { Texts } from './i18n.ts';

export interface Line {
  key: string;
  /** Set when the player's earlier runs opened this wording; the dialog marks it. */
  unlocked: 'run' | 'win' | null;
}

export const runsOf = (profile: Profile) => ({
  ended: profile.finishedRuns.length,
  won: profile.finishedRuns.filter((r) => r.status === 'completed').length,
});

/** The open wordings take turns, so two turns in a row never show the same one. */
export function pickLine(texts: Texts, base: string, turn: number, runs: { ended: number; won: number }): Line {
  const colony = (texts['colony'] ?? {}) as Texts;
  const open: Line[] = [
    { key: base, unlocked: null },
    ...[`${base}_2`, `${base}_3`].map((key) => ({ key, unlocked: null })),
    ...(runs.ended > 0 ? [{ key: `${base}_run`, unlocked: 'run' as const }] : []),
    ...(runs.won > 0 ? [{ key: `${base}_win`, unlocked: 'win' as const }] : []),
  ].filter(({ key }) => key === base || key in colony);
  const line = open[turn % open.length] ?? { key: base, unlocked: null };
  return { ...line, key: `colony.${line.key}` };
}
