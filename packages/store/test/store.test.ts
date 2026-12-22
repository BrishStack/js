import { afterEach, describe, expect, expectTypeOf, test } from 'vitest';
import { createRoot } from '@brishstack/signals';
import { batch, effect, memo, untrack } from '@brishstack/signals';
import { trackedNodeCount } from '../src/proxy.js';
import { store, unwrap, type SetStoreFunction } from '../src/index.js';

/** Run `fn` in an effect inside a root; returns the root's dispose. */
function watchEffect(fn: () => void): () => void {
  return createRoot((dispose) => {
    effect(fn);
    return dispose;
  });
}

describe('tracking', () => {
  test('reading state.a.b subscribes only to that path: writing state.a.c does not re-run the effect', () => {
    const [state, setState] = store({ a: { b: 1, c: 1 } });
    const seen: number[] = [];
    watchEffect(() => {
      seen.push(state.a.b);
    });
    setState('a', 'c', 2);
    expect(seen).toEqual([1]);
    expect(state.a.c).toBe(2);
    setState('a', 'b', 5);
    expect(seen).toEqual([1, 5]);
  });

  test('top-level and nested writes notify', () => {
    const [state, setState] = store({ n: 1, user: { name: 'a' } });
    const ns: number[] = [];
    const names: string[] = [];
    watchEffect(() => {
      ns.push(state.n);
    });
    watchEffect(() => {
      names.push(state.user.name);
    });
    setState('n', 2);
    setState('user', 'name', 'b');
    expect(ns).toEqual([1, 2]);
    expect(names).toEqual(['a', 'b']);
  });

  test('array: index reads, length reads and iteration (map, for...of, Object.keys) subscribe; push and index writes notify', () => {
    const [state, setState] = store({ list: [1, 2] });
    const first: number[] = [];
    const lengths: number[] = [];
    const mapped: number[][] = [];
    const iterated: number[][] = [];
    const keys: string[][] = [];
    watchEffect(() => {
      first.push(state.list[0]!);
    });
    watchEffect(() => {
      lengths.push(state.list.length);
    });
    watchEffect(() => {
      mapped.push(state.list.map((x) => x * 10));
    });
    watchEffect(() => {
      const out: number[] = [];
      for (const x of state.list) out.push(x);
      iterated.push(out);
    });
    watchEffect(() => {
      keys.push(Object.keys(state.list));
    });

    // push via an index write at the end
    setState('list', state.list.length, 3);
    expect(first).toEqual([1]);
    expect(lengths).toEqual([2, 3]);
    expect(mapped).toEqual([
      [10, 20],
      [10, 20, 30],
    ]);
    expect(iterated).toEqual([
      [1, 2],
      [1, 2, 3],
    ]);
    expect(keys).toEqual([
      ['0', '1'],
      ['0', '1', '2'],
    ]);

    // index write: no length or key change
    setState('list', 0, 9);
    expect(first).toEqual([1, 9]);
    expect(lengths).toEqual([2, 3]);
    expect(mapped.at(-1)).toEqual([90, 20, 30]);
    expect(iterated.at(-1)).toEqual([9, 2, 3]);
    expect(keys).toHaveLength(2);

    // shrinking length notifies length, keys and removed indices
    const third: (number | undefined)[] = [];
    watchEffect(() => {
      third.push(state.list[2]);
    });
    setState('list', 'length', 1);
    expect(third).toEqual([3, undefined]);
    expect(lengths).toEqual([2, 3, 1]);
    expect(mapped.at(-1)).toEqual([90]);
    expect(keys.at(-1)).toEqual(['0']);
    expect(first).toEqual([1, 9]);
  });

  test('a nested object keeps its proxy identity across reads (state.a === state.a)', () => {
    const [state] = store({ a: { b: 1 }, list: [{ id: 1 }] });
    expect(state.a).toBe(state.a);
    expect(state.list).toBe(state.list);
    expect(state.list[0]).toBe(state.list[0]);
    expect(state.a).not.toBe(unwrap(state).a);
  });

  test('reading with no listener or inside untrack allocates no tracking nodes', () => {
    const initial = { a: 1, nested: { b: 2 } };
    const [state] = store(initial);
    void state.a;
    void state.nested.b;
    void ('a' in state);
    void Object.keys(state);
    watchEffect(() => {
      untrack(() => state.a);
    });
    expect(trackedNodeCount(initial)).toBe(0);
    expect(trackedNodeCount(initial.nested)).toBe(0);
    watchEffect(() => {
      void state.a;
    });
    expect(trackedNodeCount(initial)).toBe(1);
  });

  test('effects over many keys: disposing them unsubscribes, and nodes do not accumulate', () => {
    const initial: Record<string, number> = {};
    for (let i = 0; i < 50; i++) initial[`k${i}`] = i;
    const [state, setState] = store(initial);
    let runs = 0;
    for (let round = 0; round < 20; round++) {
      const disposers: (() => void)[] = [];
      for (let i = 0; i < 50; i++)
        disposers.push(
          watchEffect(() => {
            runs++;
            void state[`k${i}`];
          }),
        );
      for (const dispose of disposers) dispose();
    }
    expect(runs).toBe(1000);
    // one node per key ever read, reused across rounds
    expect(trackedNodeCount(initial)).toBe(50);
    // disposed readers are gone: writes re-run nothing
    batch(() => {
      for (let i = 0; i < 50; i++) setState(`k${i}`, (v) => (v ?? 0) + 1);
    });
    expect(runs).toBe(1000);
    expect(state.k3).toBe(4);
  });

  test('symbol keys are tracked', () => {
    const sym = Symbol('s');
    const [state, setState] = store<{ [sym]: number; other: number }>({ [sym]: 1, other: 1 });
    const seen: number[] = [];
    watchEffect(() => {
      seen.push(state[sym]);
    });
    setState('other', 2);
    setState(sym, 2);
    expect(seen).toEqual([1, 2]);
    expect(Object.getOwnPropertySymbols(state)).toEqual([sym]);
  });

  test('writing an equal value (Object.is, including NaN) does not notify', () => {
    const [state, setState] = store({ n: 1, x: NaN, o: { a: 1 } });
    let runs = 0;
    watchEffect(() => {
      runs++;
      void state.n;
      void state.x;
      void state.o;
    });
    setState('n', 1);
    setState('x', NaN);
    setState('o', unwrap(state).o);
    setState({ n: 1, x: NaN });
    expect(runs).toBe(1);
    setState('x', 0);
    expect(runs).toBe(2);
  });

  test('a getter-defined property on the raw object reads through the store and stays reactive', () => {
    let getterCalls = 0;
    const [state, setState] = store({
      first: 'a',
      last: 'b',
      get full(): string {
        getterCalls++;
        return `${this.first} ${this.last}`;
      },
    });
    expect(getterCalls).toBe(0);
    const seen: string[] = [];
    watchEffect(() => {
      seen.push(state.full);
    });
    setState('first', 'x');
    expect(seen).toEqual(['a b', 'x b']);
    expect(Object.getOwnPropertyDescriptor(unwrap(state), 'full')?.get).toBeTypeOf('function');
    expect(getterCalls).toBe(2);
    // returning the state itself (raw or proxy) is not merged into itself: the getter is not read again
    setState((prev) => prev);
    setState(() => state);
    expect(getterCalls).toBe(2);
    expect(seen).toEqual(['a b', 'x b']);
  });

  test('function-valued properties are stored and read as values', () => {
    const f1 = (): number => 1;
    const f2 = (): number => 2;
    const [state, setState] = store({ fn: f1 });
    const seen: (() => number)[] = [];
    watchEffect(() => {
      seen.push(state.fn);
    });
    setState('fn', () => f2);
    expect(seen).toEqual([f1, f2]);
    expect(state.fn()).toBe(2);
  });

  test('the state proxy is read-only: direct writes throw', () => {
    const [state] = store({ a: 1, list: [1] });
    expect(() => {
      (state as { a: number }).a = 2;
    }).toThrow(TypeError);
    expect(() => {
      delete (state as { a?: number }).a;
    }).toThrow(TypeError);
    expect(() => {
      state.list.push(2);
    }).toThrow(TypeError);
    expect(() => Object.defineProperty(state, 'a', { value: 2 })).toThrow(TypeError);
    expect(state.a).toBe(1);
    expect(state.list).toEqual([1]);
  });
});

describe('setter', () => {
  test("setState('user', 'name', 'x') path form", () => {
    const [state, setState] = store({ user: { name: 'a', age: 1 } });
    const user = state.user;
    setState('user', 'name', 'x');
    expect(state.user.name).toBe('x');
    expect(state.user.age).toBe(1);
    expect(state.user).toBe(user);
    setState('user', 'age', (age) => age + 1);
    expect(state.user.age).toBe(2);
  });

  test('setState({ a: 1 }) merges and keeps other keys', () => {
    const [state, setState] = store<{ a: number; b: number; c?: number }>({ a: 0, b: 2 });
    let runsB = 0;
    watchEffect(() => {
      runsB++;
      void state.b;
    });
    setState({ a: 1, c: 3 });
    expect(unwrap(state)).toEqual({ a: 1, b: 2, c: 3 });
    expect(runsB).toBe(1);
  });

  test('setState(prev => ({ n: prev.n + 1 }))', () => {
    const [state, setState] = store({ n: 1, m: 5 });
    setState((prev) => ({ n: prev.n + 1 }));
    expect(state.n).toBe(2);
    expect(state.m).toBe(5);
    let runs = 0;
    watchEffect(() => {
      runs++;
      void state.n;
      void state.m;
    });
    // void result, own raw or own proxy: nothing is merged or notified (R6)
    setState(() => undefined);
    setState((prev) => prev);
    setState(() => state);
    expect(runs).toBe(1);
    expect(unwrap(state)).toEqual({ n: 2, m: 5 });
  });

  test('array path setter with a filter function', () => {
    const [state, setState] = store({
      todos: [
        { id: 1, done: false },
        { id: 2, done: true },
        { id: 3, done: false },
      ],
    });
    const seen: boolean[][] = [];
    watchEffect(() => {
      seen.push(state.todos.map((t) => t.done));
    });
    setState('todos', (t) => !t.done, 'done', true);
    expect(seen).toEqual([
      [false, true, false],
      [true, true, true],
    ]);
    setState('todos', (_t, i) => i > 0, 'done', false);
    expect(seen.at(-1)).toEqual([true, false, false]);
    expect(seen).toHaveLength(3);
  });

  test('path elements may be arrays of keys', () => {
    const [state, setState] = store({ a: { v: 0 }, b: { v: 0 }, c: { v: 0 }, list: [0, 0, 0] });
    setState(['a', 'c'], 'v', 1);
    setState('list', [0, 2], 7);
    expect(unwrap(state)).toEqual({ a: { v: 1 }, b: { v: 0 }, c: { v: 1 }, list: [7, 0, 7] });
  });

  test('paths of depth 4 to 6', () => {
    const [state, setState] = store({ a: { b: { c: { d: { e: { f: 0 } } } } } });
    setState('a', 'b', 'c', 'd', { e: { f: 1 } });
    expect(state.a.b.c.d.e.f).toBe(1);
    setState('a', 'b', 'c', 'd', 'e', { f: 2 });
    expect(state.a.b.c.d.e.f).toBe(2);
    setState('a', 'b', 'c', 'd', 'e', 'f', (f) => f + 1);
    expect(state.a.b.c.d.e.f).toBe(3);
  });

  test('a path through a missing value throws a clear TypeError', () => {
    const [, setState] = store<{ a?: { b: number } }>({});
    expect(() => setState('a', 'b', 1)).toThrow(/store path/);
  });

  test("assigning undefined deletes the property and 'key in state' updates", () => {
    const [state, setState] = store<{ a: number; b?: number; c?: number }>({ a: 1, b: 2, c: 3 });
    const seen: boolean[] = [];
    const keys: string[][] = [];
    watchEffect(() => {
      seen.push('b' in state);
    });
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    setState('b', undefined);
    expect(seen).toEqual([true, false]);
    expect(Object.hasOwn(unwrap(state), 'b')).toBe(false);
    expect(keys.at(-1)).toEqual(['a', 'c']);
    setState({ c: undefined });
    expect(keys.at(-1)).toEqual(['a']);
    setState('b', 5);
    expect(seen).toEqual([true, false, true]);
    expect(keys.at(-1)).toEqual(['a', 'b']);
    // deleting a missing key is a no-op
    setState('c', undefined);
    expect(keys).toHaveLength(4);
  });

  test('path set of an object value replaces it (no merge)', () => {
    const [state, setState] = store({ user: { name: 'a', age: 1 } as { name: string; age?: number } });
    const before = state.user;
    const names: string[] = [];
    watchEffect(() => {
      names.push(state.user.name);
    });
    setState('user', { name: 'b' });
    expect(unwrap(state).user).toEqual({ name: 'b' });
    expect(state.user).not.toBe(before);
    expect(names).toEqual(['a', 'b']);
  });

  test('array methods through the setter: push, splice, sort, reverse', () => {
    const [state, setState] = store({ list: [3, 1, 2] });
    const seen: number[][] = [];
    watchEffect(() => {
      seen.push([...state.list]);
    });
    setState('list', (l) => [...l, 4]);
    setState('list', (l) => [...l.slice(0, 1), ...l.slice(2)]);
    setState('list', (l) => [...l].sort((x, y) => x - y));
    // reverse via index writes in one batch
    batch(() => {
      const l = unwrap(state).list.slice();
      for (let i = 0; i < l.length; i++) setState('list', i, l[l.length - 1 - i]!);
    });
    expect(seen).toEqual([
      [3, 1, 2],
      [3, 1, 2, 4],
      [3, 2, 4],
      [2, 3, 4],
      [4, 3, 2],
    ]);
  });

  test('a store whose root is an array merges by index and takes the new length', () => {
    const [state, setState] = store([1, 2, 3]);
    const lengths: number[] = [];
    watchEffect(() => {
      lengths.push(state.length);
    });
    setState([5, 6]);
    expect(unwrap(state)).toEqual([5, 6]);
    expect(lengths).toEqual([3, 2]);
  });

  test('batched writes notify once', () => {
    const [state, setState] = store({ a: 1, b: 1 });
    let runs = 0;
    watchEffect(() => {
      runs++;
      void state.a;
      void state.b;
    });
    batch(() => {
      setState('a', 2);
      setState('b', 2);
      setState('a', 3);
    });
    expect(runs).toBe(2);
    // one merge of several keys is one update
    setState({ a: 4, b: 4 });
    expect(runs).toBe(3);
    expect([state.a, state.b]).toEqual([4, 4]);
  });

  test('effect + memo + batch interplay stays consistent', () => {
    const [state, setState] = store({ items: [{ price: 1, qty: 1 }], discount: 0 });
    let memoRuns = 0;
    const total = memo(() => {
      memoRuns++;
      return state.items.reduce((s, i) => s + i.price * i.qty, 0) - state.discount;
    });
    const seen: [number, number][] = [];
    watchEffect(() => {
      seen.push([total(), state.items.length]);
    });
    batch(() => {
      setState('items', state.items.length, { price: 10, qty: 2 });
      setState('discount', 1);
    });
    expect(seen).toEqual([
      [1, 1],
      [20, 2],
    ]);
    expect(memoRuns).toBe(2);
    setState('items', 0, 'qty', 3);
    expect(seen.at(-1)).toEqual([22, 2]);
    expect(memoRuns).toBe(3);
  });

  test('a store value is unwrapped on write: no proxies end up in raw data', () => {
    const [a] = store({ inner: { v: 1 } });
    const [b, setB] = store<{ x?: { v: number }; y?: { z: { v: number } } }>({});
    setB('x', a.inner);
    setB('y', { z: a.inner });
    const raw = unwrap(b);
    expect(raw.x).toBe(unwrap(a).inner);
    expect(raw.y!.z).toBe(unwrap(a).inner);
    expect(b.x).toBe(a.inner);
  });

  test('types for paths of depth 1 to 3', () => {
    interface S {
      n: number;
      user: { name: string; tags: string[] };
      todos: { done: boolean }[];
    }
    const [, setState] = store<S>({ n: 0, user: { name: '', tags: [] }, todos: [] });
    expectTypeOf(setState).toEqualTypeOf<SetStoreFunction<S>>();
    setState('n', (n) => {
      expectTypeOf(n).toEqualTypeOf<number>();
      return n + 1;
    });
    setState('user', 'name', (name) => {
      expectTypeOf(name).toEqualTypeOf<string>();
      return name;
    });
    setState('user', 'tags', 0, (tag) => {
      expectTypeOf(tag).toEqualTypeOf<string>();
      return tag;
    });
    setState(
      'todos',
      (todo) => {
        expectTypeOf(todo).toEqualTypeOf<{ done: boolean }>();
        return true;
      },
      'done',
      true,
    );
    setState((prev) => {
      expectTypeOf(prev).toEqualTypeOf<S>();
      return { n: prev.n };
    });
    const typeOnly = (): void => {
      // @ts-expect-error wrong value type at depth 1
      setState('n', 'x');
      // @ts-expect-error wrong value type at depth 2
      setState('user', 'name', 1);
      // @ts-expect-error unknown key at depth 3
      setState('user', 'tags', 'nope', 'x');
      // @ts-expect-error a required key cannot be deleted
      setState('n', undefined);
      // @ts-expect-error a required key cannot be deleted by a patch
      setState({ n: undefined });
    };
    void typeOnly;
  });
});

describe('wrapping rules', () => {
  test('class instances, Date, Map, Set are returned raw and not tracked', () => {
    class Point {
      constructor(public x: number) {}
    }
    const date = new Date(0);
    const map = new Map([[1, 1]]);
    const set = new Set([1]);
    const point = new Point(1);
    const bytes = new Uint8Array(2);
    const [state, setState] = store({ date, map, set, point, bytes, n: 0 });
    expect(state.date).toBe(date);
    expect(state.map).toBe(map);
    expect(state.set).toBe(set);
    expect(state.point).toBe(point);
    expect(state.bytes).toBe(bytes);
    let runs = 0;
    watchEffect(() => {
      runs++;
      void state.point.x;
      void state.map.get(1);
    });
    point.x = 2;
    map.set(1, 2);
    setState('n', 1);
    expect(runs).toBe(1);
    expect(trackedNodeCount(point)).toBe(0);
  });

  test('a frozen input throws a clear TypeError at store()', () => {
    expect(() => store(Object.freeze({ a: 1 }))).toThrow(TypeError);
    expect(() => store(Object.freeze({ a: 1 }))).toThrow(/frozen/);
    expect(() => store(Object.freeze([1]))).toThrow(/frozen/);
  });

  test('a non-plain input throws a TypeError at store()', () => {
    expect(() => store(new Map())).toThrow(TypeError);
    expect(() => store(new Date())).toThrow(/plain object/);
    expect(() => store(Object.freeze(new Map()))).toThrow(/plain object/);
  });

  test('a nested frozen object is returned raw', () => {
    const inner = Object.freeze({ b: 1 });
    const [state] = store({ inner });
    expect(state.inner).toBe(inner);
  });

  test('cyclic objects wrap and unwrap without recursion errors', () => {
    interface Node {
      name: string;
      self?: Node;
      peer?: Node;
    }
    const a: Node = { name: 'a' };
    const b: Node = { name: 'b', peer: a };
    a.self = a;
    a.peer = b;
    const [state, setState] = store(a);
    expect(state.self).toBe(state);
    expect(state.peer!.peer).toBe(state);
    expect(unwrap(state)).toBe(a);
    const seen: string[] = [];
    watchEffect(() => {
      seen.push(state.self!.peer!.name);
    });
    setState('peer', 'name', 'B');
    expect(seen).toEqual(['b', 'B']);
    // a cyclic value written through the setter
    const c: Node = { name: 'c' };
    c.self = c;
    setState('peer', c);
    expect(state.peer!.self).toBe(state.peer);
    // a cyclic plain value holding proxies unwraps in place
    const d: Node = { name: 'd', peer: state };
    d.self = d;
    expect(unwrap(d)).toBe(d);
    expect(d.peer).toBe(a);
    const list = [state, [state.peer]];
    expect(unwrap(list)).toBe(list);
    expect(list[0]).toBe(a);
    expect((list[1] as unknown[])[0]).toBe(c);
  });
});

describe('unwrap', () => {
  test('unwrap returns raw data that JSON.stringify and structuredClone accept', () => {
    const sym = Symbol('s');
    const initial = { a: { b: [1, { c: 2 }] }, s: 'x', [sym]: 1 };
    const [state, setState] = store(initial);
    setState('a', 'b', 0, 5);
    const raw = unwrap(state);
    expect(raw).toBe(initial);
    expect(unwrap(state.a)).toBe(initial.a);
    expect(JSON.stringify(raw)).toBe('{"a":{"b":[5,{"c":2}]},"s":"x"}');
    expect(structuredClone(raw)).toEqual({ a: { b: [5, { c: 2 }] }, s: 'x' });
    expect(() => structuredClone(state)).toThrow();
  });

  test('unwrap on a non-store value returns it unchanged', () => {
    const obj = { a: 1 };
    const date = new Date();
    expect(unwrap(obj)).toBe(obj);
    expect(obj).toEqual({ a: 1 });
    expect(unwrap(date)).toBe(date);
    expect(unwrap(5)).toBe(5);
    expect(unwrap(null)).toBe(null);
    expect(unwrap(undefined)).toBe(undefined);
  });
});

describe('keys named like Object.prototype members', () => {
  const protoKeys = ['toString', 'constructor', 'valueOf', 'hasOwnProperty'] as const;

  test.each(protoKeys)('adding and deleting own %s notifies key, value and memo readers (setter and patch)', (k) => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    const inherited = (Object.prototype as unknown as Record<string, unknown>)[k];
    const keys: string[][] = [];
    const values: unknown[] = [];
    const memoValues: unknown[] = [];
    const m = memo(() => state[k]);
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    watchEffect(() => {
      values.push(state[k]);
    });
    watchEffect(() => {
      memoValues.push(m());
    });

    setState(k, 5);
    expect(keys.at(-1)).toEqual(['a', k]);
    expect(values).toEqual([inherited, 5]);
    expect(memoValues).toEqual([inherited, 5]);

    setState(k, undefined);
    expect(keys.at(-1)).toEqual(['a']);
    expect(values).toEqual([inherited, 5, inherited]);
    expect(memoValues).toEqual([inherited, 5, inherited]);

    setState({ [k]: 7 });
    expect(keys.at(-1)).toEqual(['a', k]);
    expect(values.at(-1)).toBe(7);
    expect(memoValues.at(-1)).toBe(7);

    setState({ [k]: undefined });
    expect(keys.at(-1)).toEqual(['a']);
    expect(values.at(-1)).toBe(inherited);
    expect(memoValues.at(-1)).toBe(inherited);
    expect(keys).toHaveLength(5);

    // writing the inherited value itself still creates the own key
    setState(k, () => inherited);
    expect(Object.hasOwn(unwrap(state), k)).toBe(true);
    expect(keys.at(-1)).toEqual(['a', k]);
  });

  test('array method calls do not create tracking nodes; length and index readers behave as before', () => {
    const list = [1, 2];
    const [state, setState] = store({ list });
    const seen: number[][] = [];
    watchEffect(() => {
      seen.push(state.list.map((x) => x));
    });
    // length, 0 and 1 only: not map, constructor or Symbol.iterator
    expect(trackedNodeCount(list)).toBe(3);
    setState('list', 2, 3);
    expect(seen).toEqual([
      [1, 2],
      [1, 2, 3],
    ]);
  });
});

describe('frozen patches and values', () => {
  test('a frozen patch is accepted (object, updater result, array root)', () => {
    const [state, setState] = store({ a: 1, b: 1 });
    setState(Object.freeze({ a: 2 }));
    expect(unwrap(state)).toEqual({ a: 2, b: 1 });
    setState(() => Object.freeze({ b: 3 }));
    expect(unwrap(state)).toEqual({ a: 2, b: 3 });
    const [list, setList] = store([1, 2, 3]);
    setList(Object.freeze([4]) as number[]);
    expect(unwrap(list)).toEqual([4]);
  });

  test('a frozen value holding a store proxy is unwrapped into a frozen copy', () => {
    const [other] = store({ inner: { v: 1 } });
    const [state, setState] = store<{ x?: { inner: { v: number } }; y?: { v: number }[] }>({});
    setState('x', Object.freeze({ inner: other.inner }));
    setState('y', Object.freeze([other.inner]) as { v: number }[]);
    const raw = unwrap(state);
    expect(raw.x!.inner).toBe(unwrap(other).inner);
    expect(raw.y![0]).toBe(unwrap(other).inner);
    expect(Object.isFrozen(raw.x)).toBe(true);
    expect(Object.isFrozen(raw.y)).toBe(true);
    expect(structuredClone(raw)).toEqual({ x: { inner: { v: 1 } }, y: [{ v: 1 }] });
    // a frozen value without proxies is returned unchanged
    const plain = Object.freeze({ a: { b: 1 } });
    expect(unwrap(plain)).toBe(plain);
  });
});

describe('__proto__ keys', () => {
  test('a __proto__ key in a patch becomes an own data property, as JSON.parse makes it', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    const keys: string[][] = [];
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    setState(JSON.parse('{"__proto__":{"isAdmin":true}}') as Record<string, unknown>);
    const raw = unwrap(state);
    expect(Object.getPrototypeOf(raw)).toBe(Object.prototype);
    expect(state.isAdmin).toBeUndefined();
    expect(Object.hasOwn(raw, '__proto__')).toBe(true);
    expect(keys.at(-1)).toEqual(['a', '__proto__']);
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
  });

  test('a __proto__ path set writes an own property; walking through an inherited __proto__ throws', () => {
    const [state, setState] = store<Record<string, unknown>>({});
    try {
      const untypedSet = setState as (...args: unknown[]) => void;
      expect(() => untypedSet('__proto__', 'isAdmin', true)).toThrow(TypeError);
      expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
      setState('__proto__', { isAdmin: true });
      expect(Object.getPrototypeOf(unwrap(state))).toBe(Object.prototype);
      expect(state.isAdmin).toBeUndefined();
      expect(Object.hasOwn(unwrap(state), '__proto__')).toBe(true);
    } finally {
      delete (Object.prototype as unknown as Record<string, unknown>).isAdmin;
    }
  });

  test('a nested own __proto__ holding a store proxy is unwrapped without touching the prototype', () => {
    const [other] = store({ inner: { isAdmin: true } });
    const nested = JSON.parse('{"__proto__":null}') as Record<string, unknown>;
    Object.defineProperty(nested, '__proto__', {
      value: other.inner,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const [state, setState] = store<Record<string, unknown>>({});
    setState({ user: nested });
    const rawUser = unwrap(state).user as Record<string, unknown>;
    expect(Object.getPrototypeOf(rawUser)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(rawUser, '__proto__')?.value).toBe(unwrap(other).inner);
    expect((state.user as Record<string, unknown>).isAdmin).toBeUndefined();
  });
});

describe('prototype pollution guards', () => {
  const objectProtoNames = Object.getOwnPropertyNames(Object.prototype);
  const arrayProtoNames = Object.getOwnPropertyNames(Array.prototype);
  const functionProtoNames = Object.getOwnPropertyNames(Function.prototype);
  afterEach(() => {
    for (const [proto, names] of [
      [Object.prototype, objectProtoNames],
      [Array.prototype, arrayProtoNames],
      [Function.prototype, functionProtoNames],
    ] as const) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (!names.includes(name)) delete (proto as unknown as Record<string, unknown>)[name];
      }
    }
  });
  const unpolluted = (): void => {
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(objectProtoNames);
    expect(Object.getOwnPropertyNames(Array.prototype)).toEqual(arrayProtoNames);
    expect(Object.getOwnPropertyNames(Function.prototype)).toEqual(functionProtoNames);
  };

  test('a path never descends into a class instance or a Map', () => {
    class Point {
      constructor(public x: number) {}
    }
    const point = new Point(1);
    const map = new Map<string, unknown>([['k', { v: 1 }]]);
    const [state, setState] = store<{ point: Point; map: Map<string, unknown>; n: number }>({ point, map, n: 0 });
    const untypedSet = setState as (...args: unknown[]) => void;
    expect(() => untypedSet('point', 'x', 2)).toThrow(/Cannot set store path: "point" is not a plain object or array/);
    expect(() => untypedSet('point', 'constructor', 'prototype', 'polluted', 1)).toThrow(TypeError);
    expect(() => untypedSet('map', 'k', 'v', 2)).toThrow(/Cannot set store path: "map" is not a plain object or array/);
    expect(() => untypedSet('map', 'set', 'polluted', 1)).toThrow(TypeError);
    expect(point.x).toBe(1);
    expect(map.get('k')).toEqual({ v: 1 });
    expect(Object.keys(map)).toEqual([]);
    expect(unwrap(state).point).toBe(point);
    unpolluted();
  });

  test('a path key that is not a string, number or symbol is rejected', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    const untypedSet = setState as (...args: unknown[]) => void;
    expect(() => untypedSet([['__proto__']], { isAdmin: true })).toThrow(TypeError);
    expect(() => untypedSet(...(JSON.parse('[[["__proto__"]],{"isAdmin":true}]') as unknown[]))).toThrow(TypeError);
    expect(() => untypedSet({ toString: () => '__proto__' }, { isAdmin: true })).toThrow(TypeError);
    expect(() => untypedSet([['__proto__']], null)).toThrow(TypeError);
    expect(() => untypedSet('a', [{}], 1)).toThrow(TypeError);
    expect(state.isAdmin).toBeUndefined();
    expect(Object.getPrototypeOf(unwrap(state))).toBe(Object.prototype);
    expect(Object.keys(unwrap(state))).toEqual(['a']);
    unpolluted();
  });

  test('arrays of string and number keys in a path still work', () => {
    const [state, setState] = store({ a: { v: 0 }, b: { v: 0 }, list: [0, 0, 0] });
    setState(['a', 'b'], 'v', 2);
    setState('list', [0, 2], 5);
    expect(unwrap(state)).toEqual({ a: { v: 2 }, b: { v: 2 }, list: [5, 0, 5] });
  });

  test('built-in prototypes are never wrapped and cannot be written through the store', () => {
    const [state, setState] = store<Record<string, unknown>>({ list: [] });
    expect(state.__proto__).toBe(Object.prototype);
    expect((state.list as Record<string, unknown>).__proto__).toBe(Array.prototype);
    const untypedSet = setState as (...args: unknown[]) => void;
    expect(() => untypedSet('x', state.__proto__)).toThrow(TypeError);
    expect(() => untypedSet('x', 'polluted', 1)).toThrow(TypeError);
    expect(() => untypedSet('y', Object.prototype)).toThrow(TypeError);
    expect(() => untypedSet('z', Array.prototype)).toThrow(TypeError);
    // a function value is an updater, so storing one needs the `() => fn` form
    expect(() => untypedSet('f', () => Function.prototype)).toThrow(TypeError);
    expect(() => untypedSet(Object.prototype)).toThrow(TypeError);
    expect(() => untypedSet(() => Array.prototype)).toThrow(TypeError);
    expect(() => untypedSet({ w: Object.prototype })).toThrow(TypeError);
    // nested inside a value it is stored inert: no path walks into it
    untypedSet('n', { p: Object.prototype });
    expect(() => untypedSet('n', 'p', 'polluted', 1)).toThrow(TypeError);
    expect(() => store(Object.prototype)).toThrow(TypeError);
    expect(unwrap(Object.prototype)).toBe(Object.prototype);
    expect(unwrap(Array.prototype)).toBe(Array.prototype);
    unpolluted();
  });
});
