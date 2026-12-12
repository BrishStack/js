import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Three projects:
//   node     the reactive core and store, and the entry checks (no DOM globals);
//   dom      the DOM layer under happy-dom (test/web/**);
//   browser  test/web/** again plus test/browser/**, in real Chromium, Firefox and WebKit (Playwright).
// `npm test` and `npm run coverage` run node and dom; `npm run test:browser` runs browser
// (it needs `npx playwright install chromium firefox webkit` once).
export default defineConfig({
  test: {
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
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['test/**/*.test.ts'],
          exclude: ['test/web/**', 'test/browser/**'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: ['test/web/**/*.test.ts'],
          environment: 'happy-dom',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          // The DOM-layer unit tests run in real browsers too, beside the browser-only ones.
          include: ['test/web/**/*.test.ts', 'test/browser/**/*.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
          },
        },
      },
    ],
  },
});
