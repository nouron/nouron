// Which wording of a cantina line is shown: it changes from Sol to Sol, and finished runs add more.
import { describe, expect, it } from 'vitest';
import { pickLine } from '../src/api/cantinaLines.ts';

const texts = {
  colony: {
    single: 'only one',
    hello: 'a',
    hello_2: 'b',
    hello_3: 'c',
    hello_run: 'told after a run',
    hello_win: 'told after a win',
  },
};
const none = { ended: 0, won: 0 };
const over = (base: string, runs: { ended: number; won: number }, turns = 20) =>
  Array.from({ length: turns }, (_, turn) => pickLine(texts, base, turn, runs));

describe('pickLine', () => {
  it('keeps a line without variants', () => {
    expect(pickLine(texts, 'single', 7, none)).toEqual({ key: 'colony.single', unlocked: null });
  });

  it('shows every open variant and never the same one on two turns in a row', () => {
    for (const runs of [none, { ended: 1, won: 0 }, { ended: 4, won: 2 }]) {
      const keys = over('hello', runs).map((l) => l.key);
      expect(keys.every((key, i) => key !== keys[i - 1])).toBe(true);
    }
    expect(new Set(over('hello', none).map((l) => l.key))).toEqual(
      new Set(['colony.hello', 'colony.hello_2', 'colony.hello_3']),
    );
  });

  it('opens a line with the first finished run and another with the first won one, and marks them', () => {
    const unlocked = (runs: { ended: number; won: number }) => new Set(over('hello', runs).map((l) => l.unlocked));
    expect(unlocked(none)).toEqual(new Set([null]));
    expect(unlocked({ ended: 1, won: 0 })).toEqual(new Set([null, 'run']));
    expect(unlocked({ ended: 3, won: 1 })).toEqual(new Set([null, 'run', 'win']));
  });
});
