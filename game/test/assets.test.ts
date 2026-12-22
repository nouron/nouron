// The service worker downloads every image on the first start (frontend/scripts/build-sw.mjs):
// a PNG named .webp once added 48 MB to that download without anything looking wrong.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('../../frontend/static/img/', import.meta.url).pathname;
const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(join(root, f)).isFile());

describe('shipped images', () => {
  it('are really WebP when named .webp', () => {
    const wrong = files.filter(
      (f) => f.endsWith('.webp') && readFileSync(join(root, f)).toString('latin1', 8, 12) !== 'WEBP',
    );
    expect(wrong).toEqual([]);
  });

  it('stay below 700 KB each', () => {
    expect(files.filter((f) => statSync(join(root, f)).size > 700 * 1024)).toEqual([]);
  });
});
