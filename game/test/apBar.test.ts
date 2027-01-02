import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

// The bar of the upgrade button lives in the frontend, which has no test runner of its own.
interface Row {
  ap_spend: number;
  ap_for_levelup: number;
  cap_at_start?: boolean;
  ap_cap: { cap: number; spent: number; remaining: number } | null;
}
interface Bar {
  apCapLimitPlace(row: Row): { left: number; row: number } | null;
}
const script = readFileSync(new URL('../../frontend/src/lib/js/ap-bar.js', import.meta.url), 'utf8');
const scope: { NouronApBar?: Bar } = {};
runInNewContext(script, { window: scope });
const bar = scope.NouronApBar;
if (!bar) throw new Error('ap-bar.js did not register');

const row = (spend: number, needed: number, spent: number, cap: number): Row => ({
  ap_spend: spend,
  ap_for_levelup: needed,
  cap_at_start: true,
  ap_cap: { cap, spent, remaining: cap - spent },
});

test('the limit marker stands behind the last AP that still fits today', () => {
  expect(bar.apCapLimitPlace(row(0, 10, 0, 4))).toEqual({ left: 40, row: 0 });
  expect(bar.apCapLimitPlace(row(5, 12, 1, 4))).toEqual({ left: (2 / 6) * 100, row: 1 });
});

test('no limit marker when a new level can take nothing today', () => {
  expect(bar.apCapLimitPlace(row(0, 10, 4, 4))).toBeNull();
});
