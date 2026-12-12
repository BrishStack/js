import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      // Just below the measured values (97.86 / 95.36 / 99.41 / 98.5 at the time of
      // writing): a change that drops coverage fails `npm run coverage`.
      thresholds: {
        statements: 97,
        branches: 95,
        functions: 99,
        lines: 98,
      },
    },
  },
});
