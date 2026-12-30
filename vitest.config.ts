import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import brishstack from './packages/compiler/src/vite.ts';

// A module imported with `?server` is compiled for the server, so a browser test can render the
// same app on both sides (the hydration tests).
const compiler = brishstack();
const jsx = {
  ...compiler,
  transform: (code: string, id: string, options?: { ssr?: boolean }) =>
    compiler.transform(code, id, id.includes('?server') ? { ssr: true } : options),
};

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
  '@brishstack/web/server': 'web/src/server/index.ts',
  '@brishstack/web/hydrate': 'web/src/hydrate.ts',
  '@brishstack/web/tooling': 'web/src/tooling.ts',
}).map(([name, path]) => ({ find: new RegExp(`^${name}$`), replacement: source(path) }));

// Three projects:
//   node     signals, core and store, and the cross-package checks in tests/ (no DOM globals);
//   dom      the DOM renderer under happy-dom (packages/web/test/);
//   browser  the same again plus packages/web/test/browser/, in real Chromium, Firefox and WebKit.
// `npm test` and `npm run coverage` run node and dom; `npm run test:browser` runs browser
// (it needs `npx playwright install chromium firefox webkit` once).
export default defineConfig({
  // Compiles the JSX of the test files with the compiler's own plugin.
  plugins: [jsx],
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
            // Server rendering runs here, where there is no DOM.
            'packages/web/test/server/**/*.test.ts',
            'packages/compiler/test/*.test.ts',
            // JSX compiled for the server: Vite compiles a Node test as a server build.
            'packages/compiler/test/server/*.test.tsx',
            'tests/**/*.test.ts',
          ],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          // The examples are projects of their own, with their own tests.
          include: ['packages/web/test/*.test.ts', 'packages/compiler/test/runtime/*.test.tsx'],
          environment: 'happy-dom',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          // The DOM-layer unit tests run in real browsers too, beside the browser-only ones.
          include: ['packages/web/test/**/*.test.ts', 'packages/compiler/test/runtime/*.test.tsx'],
          exclude: ['packages/web/test/server/**'],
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
