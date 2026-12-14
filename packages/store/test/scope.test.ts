import { effect, onCleanup } from '@brishstack/signals';
import { expect, expectTypeOf, test } from 'vitest';
import { createStoreScope, defineStore } from '../src/define.js';

const users = createStoreScope((name: string) =>
  defineStore({ name }, (set) => ({ rename: (next: string) => set('name', next) })),
);

test('each provide has its own store, found by whatever runs inside it', () => {
  const first = users.provide((store) => {
    expect(users.use()).toBe(store);
    return store;
  }, 'Ada');
  const second = users.provide((store) => store, 'Bo');
  first.rename('Grace');
  expect([first.state.name, second.state.name]).toEqual(['Grace', 'Bo']);
});

test('is found by effects created inside, also when they run again', () => {
  const seen: string[] = [];
  const store = users.provide((store) => {
    effect(() => seen.push(`${users.use().state.name}:${store.state.name}`));
    return store;
  }, 'Ada');
  store.rename('Bo');
  expect(seen).toEqual(['Ada:Ada', 'Bo:Bo']);
});

test('returns what the function returns, and dispose ends what was created inside', () => {
  let cleaned = false;
  const result = users.provide((_, dispose) => {
    onCleanup(() => {
      cleaned = true;
    });
    dispose();
    return 42;
  }, 'x');
  expectTypeOf(result).toEqualTypeOf<number>();
  expect([result, cleaned]).toEqual([42, true]);
});

test('use outside a provide is an error, not a shared store', () => {
  expect(() => users.use()).toThrow(/provide/);
});

test('one request inside another sees its own store', () => {
  users.provide(() => {
    users.provide(() => expect(users.use().state.name).toBe('inner'), 'inner');
    expect(users.use().state.name).toBe('outer');
  }, 'outer');
});
