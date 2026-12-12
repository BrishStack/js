import { nextUniqueId } from './core/ownership.js';
import { getOwner, onCleanup } from './owner.js';
import { effect, renderEffect, signal, untrack } from './signal.js';
import type { Accessor, Setter } from './types.js';

type Deps<S> = Accessor<S> | readonly Accessor<unknown>[];

/** The values of a list of accessors, position by position (a tuple for a tuple of accessors). */
export type DepValues<D extends readonly Accessor<unknown>[]> = { [K in keyof D]: ReturnType<D[K]> };

function readDeps<S>(deps: Deps<S>): S {
  return (typeof deps === 'function' ? deps() : deps.map((dep) => dep())) as S;
}

/**
 * Wrap `fn` for use with `memo`/`effect`: only `deps` are tracked, `fn` runs
 * untracked. An array of deps yields an array (a tuple) of values. `fn` gets the
 * input, the previous input, and its own previous return value (R23; a value
 * passed explicitly to the wrapper takes its place). With `defer` the first run
 * only records the deps and returns `undefined`.
 */
export function on<const D extends readonly Accessor<unknown>[], T>(
  deps: D,
  fn: (input: DepValues<D>, prevInput: DepValues<D> | undefined, prev: T | undefined) => T,
  options?: { defer?: boolean },
): (prev?: T) => T | undefined;
export function on<S, T>(
  deps: Accessor<S>,
  fn: (input: S, prevInput: S | undefined, prev: T | undefined) => T,
  options?: { defer?: boolean },
): (prev?: T) => T | undefined;
export function on<S, T>(
  deps: Deps<S>,
  fn: (input: S, prevInput: S | undefined, prev: T | undefined) => T,
  options?: { defer?: boolean },
): (prev?: T) => T | undefined {
  let first = true;
  let prevInput: S | undefined;
  let prevValue: T | undefined;
  return function (prev) {
    const input = readDeps(deps);
    const skip = first && options?.defer === true;
    const previousInput = prevInput;
    first = false;
    prevInput = input;
    if (skip) return undefined;
    // memo and effect call this without an argument: then fn gets its own last result.
    // biome-ignore lint/complexity/noArguments: tells a call without an argument from an explicit `undefined`; a rest parameter would also change the returned function's length.
    const previous = arguments.length > 0 ? prev : prevValue;
    return (prevValue = untrack(() => fn(input, previousInput, previous)));
  };
}

/**
 * Run `cb` when `source` changes. The callback is untracked and the initial
 * run is skipped unless `immediate`. An array of sources gives `cb` an array
 * (a tuple) of values. Disposed with its owner or via the returned function.
 */
export function watch<const D extends readonly Accessor<unknown>[]>(
  source: D,
  cb: (next: DepValues<D>, prev: DepValues<D> | undefined) => void,
  options?: { immediate?: boolean },
): () => void;
export function watch<S>(
  source: Accessor<S>,
  cb: (next: S, prev: S | undefined) => void,
  options?: { immediate?: boolean },
): () => void;
export function watch<S>(
  source: Deps<S>,
  cb: (next: S, prev: S | undefined) => void,
  options?: { immediate?: boolean },
): () => void {
  return effect(
    on<S, void>(source as Accessor<S>, (next, prev) => cb(next, prev), { defer: options?.immediate !== true }),
  );
}

interface KeyEntry {
  read: Accessor<boolean>;
  write: Setter<boolean>;
  count: number;
}

/**
 * A keyed boolean selector. When the source changes, only the subscribers of
 * the old and the new key re-run (O(1) in the number of keys). Entries are
 * kept per distinct key and removed when their last subscriber is disposed.
 *
 * With a custom `equals` (anything but `===`) a source change cannot be
 * mapped to keys directly, so every registered key is re-checked (O(keys));
 * only keys whose result changed notify.
 */
export function createSelector<T, U = T>(
  source: Accessor<T>,
  equals?: (key: U, value: T) => boolean,
): (key: U) => boolean {
  const entries = new Map<U, KeyEntry>();
  let current: T | undefined;
  let initialized = false;

  renderEffect(() => {
    const next = source();
    const prev = current;
    const hadPrev = initialized;
    current = next;
    initialized = true;
    untrack(() => {
      if (equals) {
        for (const [key, entry] of entries) entry.write(equals(key, next));
        return;
      }
      if (hadPrev) entries.get(prev as unknown as U)?.write(false);
      entries.get(next as unknown as U)?.write(true);
    });
  });

  return (key) => {
    let entry = entries.get(key);
    if (!entry) {
      const value = initialized ? (current as T) : untrack(source);
      const [read, write] = signal(equals ? equals(key, value) : (key as unknown) === value);
      entry = { read, write, count: 0 };
      entries.set(key, entry);
    }
    if (getOwner()) {
      const owned = entry;
      owned.count++;
      onCleanup(() => {
        if (--owned.count === 0 && entries.get(key) === owned) entries.delete(key);
      });
    }
    return entry.read();
  };
}

/** A deterministic id: the nearest root's prefix plus a per-root counter. */
export function createUniqueId(): string {
  return nextUniqueId(getOwner() as Parameters<typeof nextUniqueId>[0]);
}
