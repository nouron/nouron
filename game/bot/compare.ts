import type { LogEntry } from './session.ts';

/** What two logs must agree on. Both sides number cantina figures, merchant items and advisors their own way. */
export function actionKey(e: LogEntry): string {
  const url = e.url.replace(/\/(advisors|accept|accept-encounter|concern|information-encounter|buy)\/\d+/, '/$1/N');
  return [e.sol, e.rule, url, e.ok, e.ap_after, e.regolith_after, e.organics_after, e.payload_hash].join(' ');
}

/** Index of the first action that differs, or null. */
export function firstDifference(expected: string[], got: string[]): number | null {
  const at = expected.findIndex((line, i) => got[i] !== line);
  if (at !== -1) return at;
  return got.length === expected.length ? null : expected.length;
}
