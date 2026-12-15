import { afterEach, beforeEach, expect, expectTypeOf, test, vi, type MockInstance } from 'vitest';
import pkg from '../packages/signals/package.json' with { type: 'json' };
import type { Accessor, DepValues, Owner, Setter, Signal, SignalOptions } from '@brishstack/signals';
import type { Component, Context, MergeProps, Renderable, SplitResult } from '@brishstack/js';

const KEY = Symbol.for('brishstack.signals');
const registry = globalThis as { [KEY]?: { version: string } };
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  delete registry[KEY];
  vi.resetModules();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
  delete registry[KEY];
});

const ENGINE = [
  'signal',
  'memo',
  'effect',
  'renderEffect',
  'batch',
  'untrack',
  'on',
  'watch',
  'createRoot',
  'getOwner',
  'runWithOwner',
  'onCleanup',
  'onMount',
  'catchError',
  'createContext',
  'useContext',
  'createSelector',
  'createUniqueId',
  'mapArray',
  'indexArray',
];

test('@brishstack/js/async exports exactly the documented names', async () => {
  const entry = await import('@brishstack/js/async');
  expect(Object.keys(entry).sort()).toEqual(['ErrorBoundary', 'Suspense', 'lazy', 'resource']);
});

test('@brishstack/signals exports exactly the engine', async () => {
  const entry = await import('@brishstack/signals');
  expect(Object.keys(entry).sort()).toEqual([...ENGINE].sort());
});

test('@brishstack/js exports the engine, the components and control flow, and nothing of the DOM', async () => {
  const entry = await import('@brishstack/js');
  expect(Object.keys(entry).sort()).toEqual(
    [
      ...ENGINE,
      'createComponent',
      'children',
      'mergeProps',
      'splitProps',
      'Show',
      'Switch',
      'Match',
      'For',
      'Index',
    ].sort(),
  );
});

test('the main entry exports the documented types', () => {
  expectTypeOf<Signal<number>>().toEqualTypeOf<[Accessor<number>, Setter<number>]>();
  expectTypeOf<SignalOptions<number>>().toHaveProperty('equals');
  expectTypeOf<Owner>().toHaveProperty('parent');
  expectTypeOf<Context<number>>().toHaveProperty('defaultValue');
});

test('the main entry exports the Component and Renderable types', () => {
  expectTypeOf<Component<{ a: number }>>().toEqualTypeOf<(props: { a: number }) => Renderable>();
  expectTypeOf<string>().toExtend<Renderable>();
  expectTypeOf<() => Node[]>().toExtend<Renderable>();
});

// Without these exports a library emitting declarations cannot name what the helpers return.
test('the main entry exports the types of the props helpers', () => {
  expectTypeOf<MergeProps<[{ a: number }, { b: string }]>>().toEqualTypeOf<{ a: number; b: string }>();
  expectTypeOf<SplitResult<{ a: number; b: string }, [['a']]>>().toEqualTypeOf<
    [Pick<{ a: number; b: string }, 'a'>, Omit<{ a: number; b: string }, 'a'>]
  >();
});

// Without this export a library emitting declarations cannot name what `on` returns for an array of deps.
test('the main entry exports the type of on/watch array inputs', () => {
  expectTypeOf<DepValues<readonly [Accessor<number>, Accessor<string>]>>().toEqualTypeOf<readonly [number, string]>();
  expectTypeOf<DepValues<Accessor<boolean>[]>>().toEqualTypeOf<boolean[]>();
});

test('the store entry exports exactly store, produce, reconcile, unwrap', async () => {
  const entry = await import('@brishstack/store');
  expect(Object.keys(entry).sort()).toEqual(['produce', 'reconcile', 'store', 'unwrap']);
});

test('the web entry exports exactly the documented names', async () => {
  const entry = await import('@brishstack/web');
  expect(Object.keys(entry).sort()).toEqual(
    [
      'template',
      'insert',
      'createComponent',
      'render',
      'setAttribute',
      'setProp',
      'className',
      'classList',
      'style',
      'sanitizeUrl',
      'delegateEvents',
      'addEventListener',
      'use',
      'spread',
      'Portal',
      'Dynamic',
      'mergeProps',
      'memo',
      'renderEffect',
      'untrack',
    ].sort(),
  );
});

test('the html entry exports exactly html, svg, mathml, live', async () => {
  const entry = await import('@brishstack/web/html');
  expect(Object.keys(entry).sort()).toEqual(['html', 'live', 'mathml', 'svg']);
});

test('live turns accessors into getters typed by their values', async () => {
  const { live } = await import('@brishstack/web/html');
  expectTypeOf(live({ when: () => 1 }, { fallback: 'x' })).toEqualTypeOf<
    { readonly when: number } & { fallback: string }
  >();
});

test('the jsx-runtime entry exports exactly jsx, jsxs, Fragment', async () => {
  const entry = await import('@brishstack/js/jsx-runtime');
  expect(Object.keys(entry).sort()).toEqual(['Fragment', 'jsx', 'jsxs']);
});

test('the jsx-dev-runtime entry exports exactly jsxDEV, Fragment', async () => {
  const entry = await import('@brishstack/js/jsx-dev-runtime');
  expect(Object.keys(entry).sort()).toEqual(['Fragment', 'jsxDEV']);
});

test('uncompiled JSX fails loudly', async () => {
  const { jsx, jsxs, Fragment } = await import('@brishstack/js/jsx-runtime');
  const dev = await import('@brishstack/js/jsx-dev-runtime');
  for (const call of [jsx, jsxs, dev.jsxDEV]) {
    expect(() => call('div', {})).toThrow(/add @brishstack\/compiler/);
  }
  for (const fragment of [Fragment, dev.Fragment]) {
    expect(() => fragment({})).toThrow(/add @brishstack\/compiler/);
  }
});

test('web re-exports the createComponent of @brishstack/js', async () => {
  const core = await import('@brishstack/js');
  const web = await import('@brishstack/web');
  expect(web.createComponent).toBe(core.createComponent);
});

test('loading the module twice warns once, naming both copies', async () => {
  registry[KEY] = { version: '9.9.9' };
  await import('@brishstack/js');
  await import('@brishstack/store');
  await import('@brishstack/web');
  await import('@brishstack/web/html');
  expect(warn).toHaveBeenCalledTimes(1);
  const message = String(warn.mock.calls[0]?.[0]);
  expect(message).toContain('@brishstack/signals');
  expect(message).toMatch(/two copies .*break reactivity/i);
  expect(message).toContain('9.9.9');
  expect(message).toContain(pkg.version);
});

test('loading once does not warn', async () => {
  await import('@brishstack/js');
  await import('@brishstack/store');
  await import('@brishstack/web');
  await import('@brishstack/web/html');
  expect(warn).not.toHaveBeenCalled();
  expect(registry[KEY]).toEqual({ version: pkg.version });
});

test('loading only the store entry twice warns once', async () => {
  await import('@brishstack/store');
  expect(warn).not.toHaveBeenCalled();
  vi.resetModules();
  await import('@brishstack/store');
  expect(warn).toHaveBeenCalledTimes(1);
});

for (const [name, load] of [
  ['main', () => import('@brishstack/js')],
  ['store', () => import('@brishstack/store')],
  ['web', () => import('@brishstack/web')],
  ['html', () => import('@brishstack/web/html')],
  ['signals', () => import('@brishstack/signals')],
  ['signals/internal', () => import('@brishstack/signals/internal')],
] as const) {
  test(`the ${name} entry alone registers its copy`, async () => {
    await load();
    expect(registry[KEY]).toEqual({ version: pkg.version });
  });

  test(`the ${name} entry alone warns once beside another copy`, async () => {
    registry[KEY] = { version: '9.9.9' };
    await load();
    expect(warn).toHaveBeenCalledTimes(1);
  });
}

test('the version constant matches package.json', async () => {
  const { VERSION } = await import('../packages/signals/src/version.js');
  expect(VERSION).toBe(pkg.version);
});
