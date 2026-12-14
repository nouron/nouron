import { describe } from 'vitest';
import golden from './golden/cantina-rare.json' with { type: 'json' };
import { cantinaParity } from './cantinaHelpers.ts';

/** Raised odds (Vitest isolates each test file): rare concerns, boosts, the nav discount, the trading post. */
describe('rare cantina paths parity with PHP', () => {
  cantinaParity(golden);
});
