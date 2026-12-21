import { readGolden } from './replayHelpers.ts';
import { describe } from 'vitest';
import { cantinaParity } from './cantinaHelpers.ts';

const golden = readGolden('cantina-rare');

/** Raised odds (Vitest isolates each test file): rare concerns, boosts, the nav discount, the trading post. */
describe('rare cantina paths parity with PHP', () => {
  cantinaParity(golden);
});
