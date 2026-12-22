import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { activeHint, hintList } from '../src/rules/hints.ts';
import { HANGAR, HARVESTER } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

const rules = config.game.onboarding;
const t = (key: string) => key;
const keys = (state: GameState, seen = false) => hintList(state, t, seen).map((h) => h.key);
const fresh = () => newRun(7n);

describe('onboarding hints', () => {
  it('a new colony is told to hire an engineer, move the harvester, explore and spend its AP', () => {
    const list = hintList(fresh(), t);
    expect(list.map((h) => h.key)).toEqual([
      'hint_1',
      'hint_2',
      'hint_agrardome',
      'hint_explore',
      'hint_spend_remaining_ap',
    ]);
    expect(list.find((h) => h.key === 'hint_spend_remaining_ap')?.textKey).toBe(
      'colony.onboarding_hint_spend_ap_navigation',
    );
    expect(list.find((h) => h.key === 'hint_explore')?.textParams).toEqual({
      ring2: expect.any(Number) as number,
      ring3: expect.any(Number) as number,
    });
  });

  it('ranks follow the order of the rules, not the order they fire in', () => {
    const state = fresh();
    state.tick = rules.hint_no_knowledge_after_tick;
    const ranks = hintList(state, t).map((h) => h.rank);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('asks for a first research once the grace period is over, and stops when one is learned', () => {
    const state = fresh();
    state.tick = rules.hint_no_knowledge_after_tick - 1;
    expect(keys(state)).not.toContain('hint_4');
    state.tick = rules.hint_no_knowledge_after_tick;
    expect(keys(state)).toContain('hint_4');
    state.knowledge.push({ researchId: 1, level: 1, apSpent: 0, statusPoints: 20 });
    expect(keys(state)).not.toContain('hint_4');
  });

  it('warns about low trust only after the first Sols', () => {
    const state = fresh();
    state.resources.trust = rules.hint_trust_threshold - 1;
    state.tick = rules.hint_trust_min_ticks - 1;
    expect(keys(state)).not.toContain('hint_5');
    state.tick = rules.hint_trust_min_ticks;
    expect(keys(state)).toContain('hint_5');
    state.resources.trust = rules.hint_trust_threshold;
    expect(keys(state)).not.toContain('hint_5');
  });

  it('flags a building close to level-down as urgent, a worn one as a repair with its name', () => {
    const state = fresh();
    const cc = state.buildings[0];
    if (!cc) throw new Error('no start building');
    cc.statusPoints = rules.hint_repair_urgent_sp;
    expect(keys(state)).toContain('hint_repair_urgent');
    cc.statusPoints = rules.hint_repair_urgent_sp + 1;
    expect(keys(state)).not.toContain('hint_repair_urgent');
    cc.statusPoints = 1;
    const repair = hintList(state, t).find((h) => h.key === 'hint_repair');
    expect(repair?.textParams).toEqual({ building: expect.stringContaining('techtree.') as string });
  });

  it('remembers a danger from an earlier run, or one in this run', () => {
    const state = fresh();
    expect(keys(state)).not.toContain('hint_encounter');
    expect(keys(state, true)).toContain('hint_encounter');
    state.events.push({ event: 'encounter.storm_warning' } as GameState['events'][number]);
    expect(keys(state)).toContain('hint_encounter');
  });

  it('shows the flight hint once a hangar stands', () => {
    const state = fresh();
    expect(keys(state)).not.toContain('hint_find_flight');
    state.buildings.push({
      buildingId: HANGAR,
      instanceId: 1,
      level: 1,
      statusPoints: 20,
      apSpent: 0,
      tileX: 1,
      tileY: 1,
      pendingUntilTick: null,
      placedAtTick: 0,
      outageUntilTick: null,
      apCapTick: null,
      apCapSpent: 0,
    });
    expect(keys(state)).toContain('hint_find_flight');
  });

  it('warns when a harvester stands on a nearly empty tile', () => {
    const state = fresh();
    const limits = config.game.harvester.resource_max as Record<string, number>;
    const tile = state.tiles.find((x) => (limits[x.tileType] ?? 0) > 0);
    if (!tile) throw new Error('no regolith tile');
    state.buildings.push({
      buildingId: HARVESTER,
      instanceId: 9,
      level: 1,
      statusPoints: 20,
      apSpent: 0,
      tileX: tile.q,
      tileY: tile.r,
      pendingUntilTick: null,
      placedAtTick: 0,
      outageUntilTick: null,
      apCapTick: null,
      apCapSpent: 0,
    });
    const max = limits[tile.tileType] ?? 0;
    tile.resourceAmount = max;
    expect(keys(state)).not.toContain('hint_harvester_low_regolith');
    tile.resourceAmount = Math.floor(max / 5);
    expect(keys(state)).toContain('hint_harvester_low_regolith');
  });

  it('tells the player to end the Sol when no AP is left', () => {
    const state = fresh();
    state.apUsed = { tick: state.tick, amount: 999 };
    const list = keys(state);
    expect(list).toContain('hint_end_sol');
    expect(list).not.toContain('hint_spend_remaining_ap');
  });

  it('activeHint is the first hint not dismissed, and null when all are', () => {
    const state = fresh();
    const all = keys(state);
    expect(activeHint(state, t, [])?.key).toBe(all[0]);
    expect(activeHint(state, t, [all[0] ?? ''])?.key).toBe(all[1]);
    expect(activeHint(state, t, all)).toBeNull();
  });
});
