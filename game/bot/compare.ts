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

// PHP writes an empty map as [], so both sides are compared in that form.
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.length === 0 ? {} : value.map(plain);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, x]) => [key, plain(x)]),
  );
}

/** Report sections both bots must fill alike. */
export const REPORT_KEYS = [
  'outcome',
  'phase2_start_sol',
  'objectives',
  'actions',
  'rejections',
  'burnout',
  'sols',
  'project_metrics',
  'regolith_path_attribution',
  'regolith_ledger',
  'zero_ap_sols',
] as const;

/** Paths at which two values differ, at most `limit` of them. */
export function differences(expected: unknown, got: unknown, path = '', limit = 8): string[] {
  const a = plain(expected);
  const b = plain(got);
  const out: string[] = [];
  const walk = (x: unknown, y: unknown, at: string) => {
    if (out.length >= limit || Object.is(x, y)) return;
    if (x !== null && y !== null && typeof x === 'object' && typeof y === 'object') {
      const left = x as Record<string, unknown>;
      const right = y as Record<string, unknown>;
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        walk(left[key], right[key], `${at}.${key}`);
      }
    } else out.push(`${at}: php ${JSON.stringify(x)} ts ${JSON.stringify(y)}`);
  };
  walk(a, b, path);
  return out;
}
