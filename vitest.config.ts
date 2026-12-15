import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import brishstack from './packages/compiler/src/vite.ts';

// Tests run against the sources, so no build is needed. Exact matches: a plain string alias
// would also catch the subpaths.
const source = (path: string) => fileURLToPath(new URL(`./packages/${path}`, import.meta.url));
const alias = Object.entries({
  '@brishstack/signals': 'signals/src/index.ts',
  // Tests run with the development warnings on.
  '@brishstack/signals/internal': 'signals/src/internal.dev.ts',
  '@brishstack/js': 'core/src/index.ts',
  '@brishstack/js/internal': 'core/src/internal.ts',
  '@brishstack/js/async': 'core/src/async/index.ts',
  '@brishstack/js/jsx-runtime': 'core/src/jsx-runtime.ts',
  '@brishstack/js/jsx-dev-runtime': 'core/src/jsx-dev-runtime.ts',
  '@brishstack/store': 'store/src/index.ts',
  '@brishstack/store/persist': 'store/src/persist.ts',
  '@brishstack/store/define': 'store/src/define.ts',
  '@brishstack/store/devtools': 'store/src/devtools.ts',
  '@brishstack/web': 'web/src/index.ts',
  '@brishstack/web/html': 'web/src/html/index.ts',
}).map(([name, path]) => ({ find: new RegExp(`^${name}$`), replacement: source(path) }));

// Three projects:
//   node     signals, core and store, and the cross-package checks in tests/ (no DOM globals);
//   dom      the DOM renderer under happy-dom (packages/web/test/);
//   browser  the same again plus packages/web/test/browser/, in real Chromium, Firefox and WebKit.
// `npm test` and `npm run coverage` run node and dom; `npm run test:browser` runs browser
// (it needs `npx playwright install chromium firefox webkit` once).
export default defineConfig({
  // Compiles the JSX of the test files with the compiler's own plugin.
  plugins: [brishstack()],
  resolve: { alias },
  test: {
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**'],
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
          include: [
            'packages/{signals,core,store}/test/**/*.test.ts',
            'packages/compiler/test/*.test.ts',
            'tests/**/*.test.ts',
          ],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: [
            'packages/web/test/*.test.ts',
            'packages/compiler/test/runtime/*.test.tsx',
            'examples/*/*/test/*.test.js',
          ],
          environment: 'happy-dom',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          // The DOM-layer unit tests run in real browsers too, beside the browser-only ones.
          // Not the examples: their state lives in modules, which only happy-dom loads anew for each test.
          include: ['packages/web/test/**/*.test.ts', 'packages/compiler/test/runtime/*.test.tsx'],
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
