import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { RuleError, transact } from '../src/action.ts';
import { indexedDbStore } from '../src/browser/indexedDbStore.ts';
import { newRun } from '../src/rules/newRun.ts';
import { parseSave, SaveError, SAVE_VERSION } from '../src/state.ts';
import { memoryStore, type SaveStore } from '../src/store.ts';

const bigSeed = 9223372036854775807n;

describe('save state', () => {
  it('survives a JSON round trip, including seeds beyond 2^53', () => {
    const state = newRun(bigSeed);
    const loaded = parseSave(JSON.parse(JSON.stringify(state)));
    expect(loaded).toEqual(state);
    expect(BigInt(loaded.seed)).toBe(bigSeed);
  });

  it.each([
    ['not an object', 'garbage'],
    ['a missing section', { version: SAVE_VERSION }],
    ['a newer version', { ...newRun(1n), version: SAVE_VERSION + 1 }],
    ['a broken seed', { ...newRun(1n), seed: '1.5' }],
  ])('rejects %s with a SaveError', (_, raw) => {
    expect(() => parseSave(raw)).toThrow(SaveError);
  });

  it('names a newer version in the error', () => {
    expect(() => parseSave({ ...newRun(1n), version: SAVE_VERSION + 1 })).toThrow(/newer/);
  });
});

describe('transact', () => {
  it('applies the change to a copy and logs the action', () => {
    const before = newRun(1n);
    const result = transact(before, { type: 'spend', amount: 5 }, (draft, action) => {
      draft.resources.credits -= action.amount;
    });
    expect(result.ok && result.state.resources.credits).toBe(before.resources.credits - 5);
    expect(result.ok && result.state.actions).toEqual([{ tick: 0, action: { type: 'spend', amount: 5 } }]);
    expect(before).toEqual(newRun(1n));
  });

  it('keeps the old state when the action fails halfway', () => {
    const before = newRun(1n);
    const result = transact(before, { type: 'spend' }, (draft) => {
      draft.resources.credits = 0;
      throw new RuleError('not_enough_ap');
    });
    expect(result).toEqual({ ok: false, error: 'not_enough_ap' });
    expect(before).toEqual(newRun(1n));
  });
});

describe('a bug inside an action', () => {
  it('is thrown, not reported as a rule violation', () => {
    expect(() =>
      transact(newRun(1n), { type: 'x' }, () => {
        throw new TypeError('boom');
      }),
    ).toThrow(TypeError);
  });
});

describe.each<[string, () => SaveStore]>([
  ['memoryStore', memoryStore],
  ['indexedDbStore', () => indexedDbStore(new IDBFactory())],
])('%s', (_, create) => {
  it('returns null before the first save, then the saved state, null after clear', async () => {
    const store = create();
    expect(await store.load()).toBeNull();
    const state = newRun(7n);
    await store.save(state);
    expect(await store.load()).toEqual(state);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});

describe('a stored state that is broken', () => {
  it('fails to load and is not overwritten by loading', async () => {
    const store = memoryStore('{"version":1}');
    await expect(store.load()).rejects.toThrow(SaveError);
    await expect(store.load()).rejects.toThrow(SaveError);
  });
});
