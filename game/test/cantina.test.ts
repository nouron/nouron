import { describe } from 'vitest';
import golden from './golden/cantina.json' with { type: 'json' };
import { cantinaParity } from './cantinaHelpers.ts';

describe('cantina and merchant parity with PHP', () => {
  cantinaParity(golden);
});
