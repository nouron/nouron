import { describe, expect, it } from 'vitest';
import { config } from '../src/data.ts';
import { activeHint, hintList } from '../src/rules/hints.ts';
import { HARVESTER } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

const rules = config.game.onboarding;
const t = (key: string) => key;
const keys = (state: GameState) => hintList(state, t).map((h) => h.key);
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

  it('explains upkeep in the Sols right after the first danger, then lets go of the bar', () => {
    const state = fresh();
    state.tick = 20;
    expect(keys(state)).not.toContain('hint_encounter');
    const danger = (tick: number) =>
      state.events.push({ event: 'encounter.storm_warning', tick } as GameState['events'][number]);
    danger(20);
    expect(keys(state)).toContain('hint_encounter');
    state.tick = 20 + rules.hint_encounter_sols;
    expect(keys(state)).not.toContain('hint_encounter');
    danger(state.tick);
    expect(keys(state)).not.toContain('hint_encounter');
  });

  it('points to find flights while a scanned find waits, a ship is free and none has flown yet', () => {
    const state = fresh();
    const tile = state.tiles.find((x) => x.ring > 1);
    if (!tile) throw new Error('no tile');
    state.ships.push({
      id: 1,
      shipId: 85,
      bay: 1,
      state: 'docked',
      statusPoints: 20,
      apSpent: 0,
      deliverAtTick: null,
      pendingUntilTick: null,
    });
    expect(keys(state)).not.toContain('hint_find_flight');
    Object.assign(tile, { eventType: 'find_small', isExplored: true, isDeepScanned: true });
    expect(keys(state)).toContain('hint_find_flight');
    state.missions.push({ key: 'mission_find_salvage', state: 'completed' } as GameState['missions'][number]);
    expect(keys(state)).not.toContain('hint_find_flight');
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
    const spare = state.tiles.find((x) => x !== tile && !x.isColonyZone && (limits[x.tileType] ?? 0) > 0);
    if (!spare) throw new Error('no second regolith tile');
    for (const x of state.tiles) if (x !== tile) x.isExplored = false;
    const low = () => hintList(state, t).find((h) => h.key === 'hint_harvester_low_regolith')?.textKey;
    expect(low()).toBe('colony.onboarding_hint_harvester_low_regolith_explore');
    spare.isExplored = true;
    expect(low()).toBe('colony.onboarding_hint_harvester_low_regolith');
  });

  it('tells the player to end the Sol when no AP is left', () => {
    const state = fresh();
    state.apUsed = { tick: state.tick, amount: 999 };
    const list = keys(state);
    expect(list).toContain('hint_end_sol');
    expect(list).not.toContain('hint_spend_remaining_ap');
  });

  it('nothing is ranked behind the fallback, where the bar would never show it', () => {
    const state = fresh();
    const ranks = (left: number) => {
      state.apUsed = { tick: state.tick, amount: left };
      return hintList(state, t).at(-1);
    };
    expect(ranks(999)?.key).toBe('hint_end_sol');
    const last = ranks(999)?.rank ?? 0;
    state.tick = 20;
    state.events.push({ event: 'encounter.storm_warning', tick: 20 } as GameState['events'][number]);
    expect(hintList(state, t).every((h) => h.rank <= last)).toBe(true);
  });

  it('activeHint is the first hint not dismissed, and null when all are', () => {
    const state = fresh();
    const all = keys(state);
    expect(activeHint(state, t, [])?.key).toBe(all[0]);
    expect(activeHint(state, t, [all[0] ?? ''])?.key).toBe(all[1]);
    expect(activeHint(state, t, all)).toBeNull();
  });
});
