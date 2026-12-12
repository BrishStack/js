import { nextUniqueId } from './graph.js';
import { getOwner, onCleanup } from './owner.js';
import { effect, renderEffect, signal, untrack } from './signal.js';
import type { Accessor, Setter } from './types.js';

type Deps<S> = Accessor<S> | readonly Accessor<unknown>[];

function readDeps<S>(deps: Deps<S>): S {
  return (typeof deps === 'function' ? deps() : deps.map((dep) => dep())) as S;
}

/**
 * Wrap `fn` for use with `memo`/`effect`: only `deps` are tracked, `fn` runs
 * untracked. An array of deps yields an array of values. With `defer` the
 * first run only records the deps and returns `undefined`.
 */
export function on<S, T>(
  deps: Deps<S>,
  fn: (input: S, prevInput: S | undefined, prev: T | undefined) => T,
  options?: { defer?: boolean },
): (prev?: T) => T | undefined {
  let first = true;
  let prevInput: S | undefined;
  return (prev) => {
    const input = readDeps(deps);
    const skip = first && options?.defer === true;
    const previousInput = prevInput;
    first = false;
    prevInput = input;
    if (skip) return undefined;
    return untrack(() => fn(input, previousInput, prev));
  };
}

/**
 * Run `cb` when `source` changes. The callback is untracked and the initial
 * run is skipped unless `immediate`. Disposed with its owner or via the
 * returned function.
 */
export function watch<S>(
  source: Deps<S>,
  cb: (next: S, prev: S | undefined) => void,
  options?: { immediate?: boolean },
): () => void {
  return effect(
    on<S, void>(source, (next, prev) => cb(next, prev), { defer: options?.immediate !== true }),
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
