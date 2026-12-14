import { runUpdates } from '@brishstack/signals/internal';
import { isPlain, ownValue, rawOf, setProperty, unwrap, wrap, type Raw } from './proxy.js';

/** Keys of a store node: indices (and `length`) for arrays, property keys for objects. */
export type StoreKey<T> = T extends readonly unknown[] ? number | 'length' : T extends object ? keyof T : never;

/** The value at `K` in `T`. */
export type StoreAt<T, K> = T extends readonly (infer U)[]
  ? K extends number
    ? U
    : K extends 'length'
      ? number
      : never
  : K extends keyof T
    ? T[K]
    : never;

/** A path element: a key, several keys, or (on arrays) a filter choosing the items to update. */
export type StorePathPart<T, K extends StoreKey<T>> =
  | K
  | readonly K[]
  | (T extends readonly (infer U)[] ? (item: U, index: number) => boolean : never);

/** The last setter argument: a value, or an updater `(prev) => next`. Store a function as `() => fn`. */
export type StoreValue<V> = V | ((prev: V) => V);

/** A shallow patch: `undefined` deletes a key, so only optional keys accept it. */
export type StorePatch<T> = { [K in keyof T]?: undefined extends T[K] ? T[K] | undefined : T[K] };

type A1<T, K1> = StoreAt<T, K1>;
type A2<T, K1, K2> = StoreAt<A1<T, K1>, K2>;
type A3<T, K1, K2, K3> = StoreAt<A2<T, K1, K2>, K3>;
type A4<T, K1, K2, K3, K4> = StoreAt<A3<T, K1, K2, K3>, K4>;
type A5<T, K1, K2, K3, K4, K5> = StoreAt<A4<T, K1, K2, K3, K4>, K5>;
type A6<T, K1, K2, K3, K4, K5, K6> = StoreAt<A5<T, K1, K2, K3, K4, K5>, K6>;

/**
 * The store setter. `setState(patch)` shallow-merges; `setState(fn)` merges
 * `fn(prev)` (returning nothing, or the state itself, changes nothing);
 * `setState(...path, value)` replaces the value at the path. Writing `undefined`
 * deletes a key. Each call notifies once.
 */
export interface SetStoreFunction<T> {
  (patch: StorePatch<T> | ((prev: T) => StorePatch<T> | T | void)): void;
  <K1 extends StoreKey<T>>(k1: StorePathPart<T, K1>, value: StoreValue<A1<T, K1>>): void;
  <K1 extends StoreKey<T>, K2 extends StoreKey<A1<T, K1>>>(
    k1: StorePathPart<T, K1>,
    k2: StorePathPart<A1<T, K1>, K2>,
    value: StoreValue<A2<T, K1, K2>>,
  ): void;
  <K1 extends StoreKey<T>, K2 extends StoreKey<A1<T, K1>>, K3 extends StoreKey<A2<T, K1, K2>>>(
    k1: StorePathPart<T, K1>,
    k2: StorePathPart<A1<T, K1>, K2>,
    k3: StorePathPart<A2<T, K1, K2>, K3>,
    value: StoreValue<A3<T, K1, K2, K3>>,
  ): void;
  <
    K1 extends StoreKey<T>,
    K2 extends StoreKey<A1<T, K1>>,
    K3 extends StoreKey<A2<T, K1, K2>>,
    K4 extends StoreKey<A3<T, K1, K2, K3>>,
  >(
    k1: StorePathPart<T, K1>,
    k2: StorePathPart<A1<T, K1>, K2>,
    k3: StorePathPart<A2<T, K1, K2>, K3>,
    k4: StorePathPart<A3<T, K1, K2, K3>, K4>,
    value: StoreValue<A4<T, K1, K2, K3, K4>>,
  ): void;
  <
    K1 extends StoreKey<T>,
    K2 extends StoreKey<A1<T, K1>>,
    K3 extends StoreKey<A2<T, K1, K2>>,
    K4 extends StoreKey<A3<T, K1, K2, K3>>,
    K5 extends StoreKey<A4<T, K1, K2, K3, K4>>,
  >(
    k1: StorePathPart<T, K1>,
    k2: StorePathPart<A1<T, K1>, K2>,
    k3: StorePathPart<A2<T, K1, K2>, K3>,
    k4: StorePathPart<A3<T, K1, K2, K3>, K4>,
    k5: StorePathPart<A4<T, K1, K2, K3, K4>, K5>,
    value: StoreValue<A5<T, K1, K2, K3, K4, K5>>,
  ): void;
  <
    K1 extends StoreKey<T>,
    K2 extends StoreKey<A1<T, K1>>,
    K3 extends StoreKey<A2<T, K1, K2>>,
    K4 extends StoreKey<A3<T, K1, K2, K3>>,
    K5 extends StoreKey<A4<T, K1, K2, K3, K4>>,
    K6 extends StoreKey<A5<T, K1, K2, K3, K4, K5>>,
  >(
    k1: StorePathPart<T, K1>,
    k2: StorePathPart<A1<T, K1>, K2>,
    k3: StorePathPart<A2<T, K1, K2>, K3>,
    k4: StorePathPart<A3<T, K1, K2, K3>, K4>,
    k5: StorePathPart<A4<T, K1, K2, K3, K4>, K5>,
    k6: StorePathPart<A5<T, K1, K2, K3, K4, K5>, K6>,
    value: StoreValue<A6<T, K1, K2, K3, K4, K5, K6>>,
  ): void;
}

/** Shallow-merge `patch` into `raw`; two arrays also take the patch's length. */
export function mergeInto(raw: Raw, patch: Raw): void {
  const keys = Reflect.ownKeys(patch);
  const arrays = Array.isArray(raw) && Array.isArray(patch);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (arrays && key === 'length') continue;
    setProperty(raw, key, unwrap(patch[key]));
  }
  if (arrays) setProperty(raw, 'length', patch.length);
}

/** Apply a whole-state update (`setState(patch)` / `setState(fn)`) to `raw`. */
function updateRoot(raw: Raw, arg: unknown): void {
  const patch = typeof arg === 'function' ? (arg as (prev: Raw) => unknown)(raw) : arg;
  if (patch === undefined || patch === null) return;
  // The state itself (its raw object or proxy, as produce and reconcile return) is never merged
  // into itself; checked before `unwrap`, which would walk the whole (proxy-free) raw graph.
  if (patch === raw || rawOf(patch) === raw) return;
  const value = unwrap(patch);
  // A patch is only read, so a frozen one is fine.
  if (!isPlain(value)) throw new TypeError('A store patch must be a plain object or array');
  mergeInto(raw, value);
}

/** A path key must be a string, number or symbol (an object could convert to '__proto__'). */
function pathKey(key: unknown): PropertyKey {
  const type = typeof key;
  if (type === 'string' || type === 'number' || type === 'symbol') return key as PropertyKey;
  throw new TypeError('Cannot set store path: a key must be a string, number or symbol');
}

/** Walk the path in `args` from index `i` (the last argument is the value or updater). */
function updatePath(target: Raw, args: readonly unknown[], i: number): void {
  const part = args[i];
  if (Array.isArray(part)) {
    for (let j = 0; j < part.length; j++) updateAt(target, pathKey(part[j]), args, i);
  } else if (typeof part === 'function') {
    if (!Array.isArray(target)) throw new TypeError('A store path filter applies to arrays only');
    const filter = part as (item: unknown, index: number) => boolean;
    for (let j = 0; j < target.length; j++) if (filter(target[j], j)) updateAt(target, j, args, i);
  } else {
    updateAt(target, pathKey(part), args, i);
  }
}

function updateAt(target: Raw, key: PropertyKey, args: readonly unknown[], i: number): void {
  if (i + 2 < args.length) {
    // Only own values: a path never walks into a prototype (`__proto__`, `constructor`).
    // Only plain objects and arrays are walked: never a prototype, class instance or Map.
    const next = ownValue(target, key);
    if (!isPlain(next)) {
      const kind = next === null ? 'null' : typeof next === 'object' ? 'not a plain object or array' : typeof next;
      throw new TypeError(`Cannot set store path: "${String(key)}" is ${kind}`);
    }
    updatePath(next, args, i + 1);
    return;
  }
  let value = args[i + 1];
  if (typeof value === 'function') {
    const prev = ownValue(target, key);
    value = (value as (prev: unknown) => unknown)(prev);
    // An updater returning the raw value it was given (as produce and reconcile do) changes
    // nothing; checked before `unwrap`, which would walk the whole (proxy-free) raw graph.
    if (prev !== undefined && Object.is(value, prev)) return;
  }
  setProperty(target, key, unwrap(value));
}

/**
 * A reactive nested store over a plain object or array: reads through `state`
 * are tracked per property, writes go through `setState`. Updaters and filters
 * receive the raw (unproxied) values.
 */
export function store<T extends object>(initial: T): [state: T, setState: SetStoreFunction<T>] {
  const raw = unwrap(initial) as unknown as Raw;
  if (!isPlain(raw)) throw new TypeError('store() needs a plain object or array');
  if (Object.isFrozen(raw)) throw new TypeError('store() cannot wrap a frozen object: pass a copy');
  const setState = (...args: unknown[]): void => {
    runUpdates(() => {
      if (args.length < 2) updateRoot(raw, args[0]);
      else updatePath(raw, args, 0);
    });
  };
  return [wrap(raw) as unknown as T, setState as SetStoreFunction<T>];
}
