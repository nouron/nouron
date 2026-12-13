import { describe, expect, it } from 'vitest';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

// The recorded runs rarely hit these limits of StormFrontService::secure().
function stormAnnounced(): GameState {
  const state = newRun(1n);
  state.tick = 4;
  state.events.push({ tick: 4, event: 'encounter.storm_warning', area: 'encounter' });
  const template = state.buildings[0];
  if (template) state.buildings.push({ ...template, buildingId: 28, level: 1, tileX: null, tileY: null });
  return state;
}

const secure = (buildingId: number): Action => ({ type: 'secure', buildingId, instanceId: 1 });

function after(state: GameState, move: Action): GameState {
  const result = act(state, move);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

describe('securing buildings', () => {
  it('secures a building once', () => {
    const secured = after(stormAnnounced(), secure(25));
    expect(act(secured, secure(25))).toEqual({ ok: false, error: 'already_secured' });
  });

  it('stops at the cap per Sol', () => {
    const state = stormAnnounced();
    state.resources.trust = 100;
    const template = state.buildings[0];
    if (template) state.buildings.push({ ...template, buildingId: 41, level: 1 });
    expect(act(after(after(state, secure(25)), secure(28)), secure(41))).toEqual({ ok: false, error: 'secure_cap' });
  });

  it('needs an action point', () => {
    const state = stormAnnounced();
    state.apUsed = { tick: 4, amount: 99 };
    expect(act(state, secure(25))).toEqual({ ok: false, error: 'ap_limit' });
  });

  it('cannot secure the Harvester, nor anything once the storm has struck', () => {
    const state = stormAnnounced();
    expect(act(state, secure(27))).toEqual({ ok: false, error: 'not_secure_target' });
    state.tick = 6;
    expect(act(state, secure(25))).toEqual({ ok: false, error: 'no_storm_front' });
  });
});
