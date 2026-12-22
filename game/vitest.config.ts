import { defineConfig } from 'vitest/config';

// The replay and bot tests take 2-4 s alone and more on a busy machine (CI, parallel runs); the 5 s default made them flaky.
export default defineConfig({ test: { testTimeout: 60_000 } });
