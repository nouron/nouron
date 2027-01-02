// Owner 2027-01-02: apart from the drone nothing in the hangar flies. Only other people's spaceships are still called ships.
import { expect, it } from 'vitest';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };

/** Spaceships of others: a wreck, a client, passengers, the freighters of other concessions. */
const FOREIGN = [
  'colony.bar_concern_mercenary_intro',
  'colony.codex_entry_mercenary_1',
  'colony.codex_entry_veteran_4',
  'colony.find_large',
  'colony.request_delivery_ask',
  'comm_log.nexus_events.run.nexus_request.body_delivery',
];

function hits(value: unknown, pattern: RegExp, path = ''): string[] {
  if (typeof value === 'string') return pattern.test(value.replace(/:\w+/g, '')) ? [path] : [];
  return Object.entries(value as object).flatMap(([k, v]) => hits(v, pattern, path ? `${path}.${k}` : k));
}

it('calls the own vehicles by their new names', () => {
  expect(hits(de, /schiff|frachter|korvette|bergungsfl[uü]g|am himmel|flugunfähig/i).sort()).toEqual(FOREIGN);
  expect(hits(en, /\b(space)?ships?\b|freighter|corvette|salvage flight|unable to fly/i).sort()).toEqual(FOREIGN);
});
