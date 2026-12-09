import { defineConfig } from 'vitest/config';

// Relative base so the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  build: { target: 'es2020' },
  // Building and solving full 128×128 levels takes a few seconds per test.
  test: { testTimeout: 60000, setupFiles: ['tests/setup.ts'] },
});
