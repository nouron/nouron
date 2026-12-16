import { describe, expect, it } from 'vitest';
import { act, type Action } from '../src/rules/actions.ts';
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';

function ready(): GameState {
  const state = newRun(1n);
  const template = state.buildings[0];
  if (template) state.buildings.push({ ...template, buildingId: 44, level: 1, tileX: null, tileY: null });
  return state;
}

const research = (order: string, ap: number) => ({ type: 'research', id: 91, order, ap }) as Action;

describe('research orders', () => {
  it('rejects an order it does not know instead of investing', () => {
    expect(act(ready(), research('remove', 1))).toEqual({ ok: false, error: 'unknown_order' });
  });

  it('shrinks a large amount to what fits, as PHP does, without an upper bound', () => {
    expect(act(ready(), research('add', 50))).toMatchObject({ ok: true });
  });

  it('rejects amounts below one', () => {
    expect(act(ready(), research('add', 0))).toEqual({ ok: false, error: 'invalid_ap' });
  });
});
