import { effect } from '@brishstack/signals';
import { expect, expectTypeOf, test } from 'vitest';
import { asyncAction, defineStore } from '../src/define.js';

/** A promise settled by the test. */
function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const create = () =>
  defineStore({ items: [] as string[] }, (set) => ({
    load: asyncAction(async (from: Promise<string>) => {
      const item = await from;
      set('items', (items) => [...items, item]);
      return item;
    }),
  }));

test('is pending while it runs and returns what the function returns', async () => {
  const list = create();
  const request = deferred();
  const states: boolean[] = [];
  effect(() => states.push(list.load.pending()));
  const running = list.load(request.promise);
  expect(list.load.pending()).toBe(true);
  request.resolve('a');
  await expect(running).resolves.toBe('a');
  expect(states).toEqual([false, true, false]);
  expect(list.state.items).toEqual(['a']);
  expectTypeOf(running).toEqualTypeOf<Promise<string>>();
});

test('stays pending until the last of several calls is over', async () => {
  const list = create();
  const [one, two] = [deferred(), deferred()];
  const first = list.load(one.promise);
  const second = list.load(two.promise);
  two.resolve('two');
  await second;
  expect(list.load.pending()).toBe(true);
  one.resolve('one');
  await first;
  expect(list.load.pending()).toBe(false);
});

test('keeps the error, still rejects, and clears it on the next call', async () => {
  const list = create();
  const failed = deferred();
  const running = list.load(failed.promise);
  const error = new Error('offline');
  failed.reject(error);
  await expect(running).rejects.toBe(error);
  expect([list.load.error(), list.load.pending()]).toEqual([error, false]);
  const next = deferred();
  const again = list.load(next.promise);
  expect(list.load.error()).toBeUndefined();
  next.resolve('a');
  await again;
});

test('a late failure of an earlier call does not replace the newer result', async () => {
  const list = create();
  const [old, recent] = [deferred(), deferred()];
  const first = list.load(old.promise);
  const second = list.load(recent.promise);
  recent.resolve('new');
  await second;
  old.reject(new Error('stale'));
  await expect(first).rejects.toThrow('stale');
  expect(list.load.error()).toBeUndefined();
});

test('turns a function that throws at once into a rejection', async () => {
  const broken = asyncAction(() => {
    throw new Error('no');
  });
  await expect(broken()).rejects.toThrow('no');
  expect(broken.pending()).toBe(false);
});

test('calling it inside an effect does not subscribe the effect to its state', async () => {
  const list = create();
  let runs = 0;
  effect(() => {
    runs++;
    void list.load(Promise.resolve('a'));
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(runs).toBe(1);
});
