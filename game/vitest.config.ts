import { defineConfig } from 'vitest/config';

// The replay and bot tests take 2-4 s alone and more on a busy machine (CI, parallel runs); the 5 s default made them flaky.
export default defineConfig({
  test: { testTimeout: 60_000 },
  // Some tests import frontend modules. Their tsconfig extends a file SvelteKit generates, which CI's
  // core job does not have, so the transform reads no tsconfig at all.
  // @ts-expect-error Vite passes this through to the transformer but does not list it in its types.
  oxc: { tsconfig: false },
});
