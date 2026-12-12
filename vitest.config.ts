import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      // Just below the measured values (98.28 / 95.36 / 99.44 / 99.0 after the engine
      // split): a change that drops coverage fails `npm run coverage`.
      thresholds: {
        statements: 98,
        branches: 95,
        functions: 99,
        lines: 98.5,
      },
    },
  },
});
