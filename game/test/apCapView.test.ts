import { expect, test } from 'vitest';
import { buildingRow } from '../src/api/colony.ts';
import { familyState } from '../src/api/hangar.ts';
import { config } from '../src/data.ts';
import { advisorId } from '../src/rules/ap.ts';
import { recordDaily } from '../src/rules/knowledge.ts';
import { newRun } from '../src/rules/newRun.ts';

// Dismissing the specialist mid-Sol lowers the cap below what was already invested: show 4/4, never 4/1.
const t = (key: string) => key;

test('a building never shows more AP spent than its cap', () => {
  const state = newRun(1n);
  const [building] = state.buildings;
  if (!building) throw new Error('no building');
  state.advisors = [{ personellId: advisorId('engineer'), rank: 3, activeTicks: 0, lockedUntilTick: null }];
  const spent = buildingRow(state, building, t).ap_cap.cap;
  Object.assign(building, { apCapTick: state.tick, apCapSpent: spent });
  state.advisors = [];
  expect(buildingRow(state, building, t).ap_cap).toEqual({ cap: spent, spent, remaining: 0 });
});

test('a training never shows more AP spent than its cap', () => {
  const state = newRun(1n);
  const [family] = Object.keys(config.path_depth.family_unlock_hangar_level) as Parameters<typeof familyState>[1][];
  if (!family) throw new Error('no family');
  state.advisors = [{ personellId: advisorId('pilot'), rank: 3, activeTicks: 0, lockedUntilTick: null }];
  const spent = familyState(state, family).ap_cap.cap;
  recordDaily(state, `training:${family}`, spent);
  state.advisors = [];
  expect(familyState(state, family).ap_cap).toEqual({ cap: spent, spent, remaining: 0 });
});
