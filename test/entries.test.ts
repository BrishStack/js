import { expect, test } from 'vitest';

// Runs in the node project: no `document`, no `window`. Every entry must load there, so server
// code and tools can import it; the DOM is touched only when a helper is called.
test('every entry imports without a DOM', async () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
  expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
  const entries = await Promise.all([
    import('../src/index.js'),
    import('../src/store/index.js'),
    import('../src/web/index.js'),
    import('../src/html/index.js'),
    import('../src/jsx-runtime.js'),
    import('../src/jsx-dev-runtime.js'),
  ]);
  for (const entry of entries) expect(Object.keys(entry).length).toBeGreaterThan(0);
  const web = entries[2];
  // Creating a template does not parse it yet.
  expect(typeof web.template('<p></p>')).toBe('function');
  // Nor does defining a component that uses \`html\`: templates are parsed on first use.
  const { html } = entries[3];
  expect(typeof html).toBe('function');
});
