// Every text the local API asks for by name exists in both languages.
import { globSync, readFileSync } from 'node:fs';
import { expect, it, test } from 'vitest';
import { config } from '../src/data.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };

test.each([
  ['de', de],
  ['en', en],
])('no text key is missing in %s', (_, lang: Record<string, unknown>) => {
  const missing = globSync('src/**/*.ts', { cwd: `${import.meta.dirname}/..` }).flatMap((file) => {
    const source = readFileSync(`${import.meta.dirname}/../${file}`, 'utf8');
    return [...source.matchAll(/\bt\(\s*'([a-z_]+)\.([A-Za-z0-9_]+)'/g)]
      .filter(([, area = '', key = '']) => !(key in ((lang[area] as object | undefined) ?? {})))
      .map(([call]) => `${file}: ${call}`);
  });
  expect(missing).toEqual([]);
});

it('the Nexus greeting names the real deadline of phase 1', () => {
  for (const [texts, word] of [
    [de, 'bis Sol'],
    [en, 'by Sol'],
  ] as const) {
    expect(JSON.stringify(texts)).toContain(`${word} ${config.game.run.phase1_deadline_sol} `);
    expect(JSON.stringify(texts)).not.toContain(`${word} 30`);
  }
});
