// Names of buildings, knowledge, ships and advisors inside a text (the narrow coloured bar before them).
import { expect, it } from 'vitest';
import { mentionFinder } from '../../frontend/src/lib/mentions.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };

const find = mentionFinder(de.techtree, de.colony.nav_techtree);
const names = (text: string, except?: string) =>
  find(text, except).flatMap((p) => (p.kind ? [`${p.kind}:${p.text}`] : []));

it('finds every kind of name and leaves the text as it is', () => {
  const text = 'Der Baumeister repariert das Analytik-Labor, die Drohne sucht. Geologie & Rohstoffgewinnung hilft.';
  expect(names(text)).toEqual([
    'personell:Baumeister',
    'building:Analytik-Labor',
    'ship:Drohne',
    'research:Geologie & Rohstoffgewinnung',
  ]);
  expect(
    find(text)
      .map((p) => p.text)
      .join(''),
  ).toBe(text);
});

it('knows endings and the short word for the lab, but no compounds', () => {
  expect(names('Zustand des Hangars, zwei Drohnen, Labor oder Cantina')).toEqual([
    'building:Hangars',
    'ship:Drohnen',
    'building:Labor',
    'building:Cantina',
  ]);
  expect(names('Cantina-Angebote, Hangarbuchten, Nexus-Frachter, Laborant')).toEqual([]);
});

it('does not mark the thing a card is about', () => {
  expect(names('Ohne Kommandozentrale kein Hangar.', 'Kommandozentrale | 2')).toEqual(['building:Hangar']);
});

it('uses one full name per knowledge in both languages', () => {
  expect(de.techtree.knowledge_construction).toBe('Bautechnik & Materialverarbeitung');
  expect(en.techtree.knowledge_construction).toBe('Construction & Materials Processing');
  expect(JSON.stringify(de)).not.toMatch(/Baukunde|Kartographie|Stratege|Geologie(?! &)|Agronomie(?! &)/);
  expect(JSON.stringify(en)).not.toMatch(/Strategist|Geology(?! &)|Agronomy(?! &)|Medicine & Wellbeing/);
  const inEnglish = mentionFinder(en.techtree, en.colony.nav_techtree);
  expect(inEnglish('The Engineer builds the Hangar').filter((p) => p.kind)).toHaveLength(2);
});
