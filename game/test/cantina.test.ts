import { readGolden } from './replayHelpers.ts';
import { describe } from 'vitest';
import { cantinaParity } from './cantinaHelpers.ts';

const golden = readGolden('cantina');

describe('cantina and merchant parity with PHP', () => {
  cantinaParity(golden);
});
