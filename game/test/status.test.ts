import { describe, expect, it } from 'vitest';
import { statusValue } from '../src/rules/economy.ts';

describe('status points', () => {
  it('reach exactly zero after repeated decay, as stored by the PHP game', () => {
    let status = 20;
    for (let sol = 0; sol < 50; sol++) status = statusValue(status - 0.4);
    expect(status).toBe(0);
  });
});
