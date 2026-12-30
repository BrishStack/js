import { expect, test } from 'vitest';

// Runs in the node project: no `document`, no `window`. Every entry must load there, so server
// code and tools can import it; the DOM is touched only when a helper is called.
test('every entry imports without a DOM', async () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
  expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
  const entries = await Promise.all([
    import('@brishstack/web'),
    import('@brishstack/web/html'),
    import('@brishstack/web/server'),
    import('@brishstack/web/hydrate'),
    import('@brishstack/web/tooling'),
    import('@brishstack/signals'),
    import('@brishstack/signals/internal'),
    import('@brishstack/js'),
    import('@brishstack/js/internal'),
    import('@brishstack/js/async'),
    import('@brishstack/js/jsx-runtime'),
    import('@brishstack/js/jsx-dev-runtime'),
    import('@brishstack/store'),
    import('@brishstack/store/devtools'),
    import('@brishstack/store/define'),
    import('@brishstack/store/persist'),
  ]);
  for (const entry of entries) expect(Object.keys(entry).length).toBeGreaterThan(0);
  const web = entries[0];
  // Creating a template does not parse it yet.
  expect(typeof web.template('<p></p>')).toBe('function');
  // Nor does defining a component that uses \`html\`: templates are parsed on first use.
  const { html } = entries[1];
  expect(typeof html).toBe('function');
});
