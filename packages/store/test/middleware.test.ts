import { effect } from '@brishstack/signals';
import { expectTypeOf } from 'vitest';
import { expect, test } from 'vitest';
import { defineStore, type Middleware } from '../src/define.js';
import { devtools } from '../src/devtools.js';
import { persisted, type PersistStorage } from '../src/persist.js';
import { reconcile, unwrap } from '../src/index.js';

const counter = (middleware: Middleware[]) =>
  defineStore(
    { n: 0 },
    (set, state) => ({
      add(by: number) {
        set('n', (n) => n + by);
        return state.n;
      },
    }),
    { middleware },
  );

test('wraps every action, the first one outermost, and passes the result through', () => {
  const log: string[] = [];
  const named = (name: string): Middleware => ({
    action(call, next) {
      log.push(`${name} before ${call.name}(${call.args.join()}) n=${(call.state as { n: number }).n}`);
      const result = next();
      log.push(`${name} after ${String(result)}`);
      return result;
    },
  });
  const store = counter([named('a'), named('b')]);
  expect(store.add(2)).toBe(2);
  expect(log).toEqual(['a before add(2) n=0', 'b before add(2) n=0', 'b after 2', 'a after 2']);
});

test('can stop an action', () => {
  const store = counter([{ action: (call, next) => ((call.args[0] as number) < 0 ? undefined : next()) }]);
  store.add(-1);
  store.add(3);
  expect(store.state.n).toBe(3);
});

test('can undo, and sees reset as an action', () => {
  const past: unknown[] = [];
  const names: string[] = [];
  let undo = () => {};
  const history: Middleware = {
    init({ set }) {
      undo = () => set(reconcile(past.pop() as object));
    },
    action(call, next) {
      names.push(call.name);
      past.push(structuredClone(unwrap(call.state)));
      return next();
    },
  };
  const store = counter([history]);
  store.add(1);
  store.add(1);
  store.reset();
  expect(names).toEqual(['add', 'add', 'reset']);
  undo();
  expect(store.state.n).toBe(2);
});

test('writes by middleware and action notify once together', () => {
  const store = defineStore({ n: 0, calls: 0 }, (set) => ({ add: () => set('n', (n) => n + 1) }), {
    middleware: [
      {
        action(call, next) {
          call.set('calls' as never, ((calls: number) => calls + 1) as never);
          return next();
        },
      },
    ],
  });
  let runs = 0;
  effect(() => {
    store.state.n;
    store.state.calls;
    runs++;
  });
  store.add();
  expect([store.state.n, store.state.calls, runs]).toEqual([1, 1, 2]);
});

test('persisted saves and restores a defined store', () => {
  const items = new Map<string, string>();
  const storage: PersistStorage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) };
  counter([persisted({ key: 'k', storage })]).add(5);
  const again = counter([persisted({ key: 'k', storage })]);
  expect(again.state.n).toBe(5);
  again.reset();
  expect(items.get('k')).toBe(JSON.stringify({ v: 0, data: { n: 0 } }));
});

test('a middleware for any store does not turn the state type into any', () => {
  const storage: PersistStorage = { getItem: () => null, setItem: () => {} };
  const typed = defineStore(
    { items: [] as { id: number }[] },
    (set, state) => {
      expectTypeOf(state.items).toEqualTypeOf<{ id: number }[]>();
      return { clear: () => set('items', []) };
    },
    { middleware: [persisted({ key: 'k', storage }), devtools()] },
  );
  expectTypeOf(typed.state.items).toEqualTypeOf<{ id: number }[]>();
});

test('persisted can stop saving and clear what was saved', () => {
  const items = new Map<string, string>();
  const storage: PersistStorage = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: (k) => items.delete(k),
  };
  const saving = persisted({ key: 'k', storage });
  const store = counter([saving]);
  store.add(1);
  saving.stop();
  saving.clear();
  store.add(1);
  expect(items.size).toBe(0);
  expect(() => counter([saving])).toThrow(/one store/);
});

test('refuses the reserved action names in the types', () => {
  expect(() =>
    // @ts-expect-error `reset` is the store's own
    defineStore({}, () => ({ reset: () => 1 })),
  ).toThrow(TypeError);
});
