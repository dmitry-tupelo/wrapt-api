import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Starting a Postgres container takes a few seconds, the first image pull much longer.
    hookTimeout: 120_000,
  },
});
