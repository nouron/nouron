import { expect, it } from 'vitest';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };

// The run opens with one of these at random, so every entry must be complete in both languages.
it('has the same complete opening quotes in both languages', () => {
  expect(Object.keys(de.quotes).length).toBeGreaterThan(5);
  expect(Object.keys(en.quotes)).toEqual(Object.keys(de.quotes));
  for (const quote of [...Object.values(de.quotes), ...Object.values(en.quotes)]) {
    expect(quote.text).toMatch(/^\S.*[.!?]$/);
    expect(quote.source).toMatch(/^.+, .+ \(\d{4}\)$/);
  }
});
