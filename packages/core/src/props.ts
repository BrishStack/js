import { memo } from '@brishstack/signals';
import type { Accessor } from '@brishstack/signals';

type Source = object | null | undefined | false;
// biome-ignore lint/complexity/noBannedTypes: `{}` is the identity for intersections and merges; `object` or `unknown` would change the inferred props types.
type Obj<S> = S extends object ? S : {};

type Merge2<A, B> = {
  [K in keyof A | keyof B]: K extends keyof B
    ? K extends keyof A
      ? undefined extends B[K]
        ? Exclude<B[K], undefined> | A[K]
        : B[K]
      : B[K]
    : K extends keyof A
      ? A[K]
      : never;
};

/** Later sources override earlier ones; `undefined` in a later source does not. */
export type MergeProps<T extends readonly Source[]> = T extends readonly [infer H, ...infer R extends readonly Source[]]
  ? R extends readonly []
    ? Obj<H>
    : Merge2<Obj<H>, MergeProps<R>>
  : // biome-ignore lint/complexity/noBannedTypes: an empty merge is the empty props type `{}`, as in Solid.
    {};

function enumerableKeys(source: object): (string | symbol)[] {
  return Reflect.ownKeys(source).filter((key) => Object.getOwnPropertyDescriptor(source, key)?.enumerable);
}

/**
 * Merge props objects. Every merged property is a getter that reads the
 * sources from last to first at read time, so source getters stay lazy and
 * reactive and an `undefined` value falls through to an earlier source.
 */
export function mergeProps<T extends readonly Source[]>(...sources: T): MergeProps<T> {
  const live = sources.filter((s): s is object => typeof s === 'object' && s !== null);
  const merged = {};
  const keys = new Set<string | symbol>();
  for (const source of live) for (const key of enumerableKeys(source)) keys.add(key);
  for (const key of keys) {
    Object.defineProperty(merged, key, {
      enumerable: true,
      configurable: true,
      get() {
        for (let i = live.length - 1; i >= 0; i--) {
          const source = live[i] as Record<string | symbol, unknown>;
          // `in` first: on a store it subscribes to the key appearing; `hasOwn` drops inherited values.
          if (!(key in source) || !Object.hasOwn(source, key)) continue;
          const value = source[key];
          if (value !== undefined) return value;
        }
        return undefined;
      },
    });
  }
  return merged as MergeProps<T>;
}

export type SplitResult<T, G extends readonly (readonly PropertyKey[])[]> = [
  ...{ [I in keyof G]: Pick<T, Extract<G[I][number], keyof T>> },
  Omit<T, G[number][number]>,
];

/**
 * Split `props` into one object per key group plus a rest object. Properties
 * are forwarded through getters, so nothing is read until accessed and
 * reactivity is preserved. The first group claiming a key wins.
 */
export function splitProps<T extends object, const G extends readonly (readonly (keyof T)[])[]>(
  props: T,
  ...keys: G
): SplitResult<T, G> {
  // Own enumerable keys only, for the groups and for rest alike: an inherited or
  // non-enumerable key is in neither.
  const own = enumerableKeys(props);
  const ownSet = new Set(own);
  const claimed = new Set<string | symbol>();
  const forward = (target: object, key: string | symbol): void => {
    Object.defineProperty(target, key, {
      enumerable: true,
      configurable: true,
      get: () => (props as Record<string | symbol, unknown>)[key],
    });
  };
  const result: object[] = keys.map((group) => {
    const picked = {};
    for (const key of group as readonly (string | symbol)[]) {
      if (claimed.has(key) || !ownSet.has(key)) continue;
      claimed.add(key);
      forward(picked, key);
    }
    return picked;
  });
  const rest = {};
  for (const key of own) if (!claimed.has(key)) forward(rest, key);
  result.push(rest);
  return result as unknown as SplitResult<T, G>;
}

function resolve(value: unknown): unknown {
  while (typeof value === 'function') value = (value as () => unknown)();
  return Array.isArray(value) ? value.map(resolve) : value;
}

function flatten(value: unknown, out: unknown[]): unknown[] {
  if (Array.isArray(value)) for (const item of value) flatten(item, out);
  else if (value != null && typeof value !== 'boolean') out.push(value);
  return out;
}

export function hasAccessor(items: readonly unknown[]): boolean {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (typeof item === 'function' || (Array.isArray(item) && hasAccessor(item))) return true;
  }
  return false;
}

/**
 * `value` with every accessor in it made a memo, so reading it again gives what it made instead of
 * making it again: otherwise what reads a component's `<Show />` would create the component anew
 * each time it changed, losing its state and fetching again.
 */
export function isolate(value: unknown): unknown {
  if (typeof value === 'function') return memo(() => isolate(value()));
  return Array.isArray(value) && hasAccessor(value) ? value.map(isolate) : value;
}

/**
 * Resolve a children value: nested accessors and arrays are unwrapped inside
 * a memo, so the source runs once and re-runs only when its dependencies
 * change, and so does each accessor in it. `toArray` flattens and drops `null`, `undefined` and booleans.
 */
export function children(fn: Accessor<unknown>): Accessor<unknown> & { toArray(): unknown[] } {
  const source = memo(() => isolate(fn()));
  const resolved = memo(() => resolve(source()));
  return Object.assign(() => resolved(), {
    toArray: () => flatten(resolved(), []),
  });
}
