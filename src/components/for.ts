import { indexArray, mapArray } from '../reactive/arrays.js';
import { children } from '../reactive/props.js';
import { untrack } from '../reactive/signal.js';
import type { Accessor } from '../reactive/types.js';
import type { Renderable } from '../web/types.js';
import { checkValue, live } from './show.js';

type Each<T> = readonly T[] | null | undefined | false;

/**
 * Resolve a row's accessors in the row's own owner: a change re-runs that row's alone, and what
 * they create has its context and is disposed with it.
 */
function settle(row: Renderable): Renderable {
  return typeof row === 'function' || Array.isArray(row) ? (children(() => row) as Accessor<Renderable>) : row;
}

/**
 * One row per item of `each`, by identity or by `key`: reordering moves rows instead of creating
 * them. `item` is a plain value and `index` an accessor. `fallback` shows while there are no items.
 * With `key`, a reused row keeps the item it was created with, even when a new object has its key.
 */
export function For<T>(props: {
  each: Each<T>;
  key?: (item: T) => unknown;
  fallback?: Renderable;
  children: (item: T, index: Accessor<number>) => Renderable;
}): Renderable {
  const row = untrack(() => props.children);
  const key = untrack(() => props.key);
  return mapArray<T, Renderable>(
    () => checkValue(props.each, 'For'),
    // `mapArray` makes an index signal only for a mapper that declares the parameter.
    row.length > 1
      ? (item, index) => settle(row(item, index))
      : (item) => settle((row as (item: T) => Renderable)(item)),
    // `mapArray` reads an `undefined` key option as none.
    { key: key as (item: T) => unknown, fallback: () => live(() => props.fallback) },
  );
}

/**
 * One row per position of `each`, for lists of values that change in place. `item` is an accessor
 * and `index` a plain number. `fallback` shows while there are no items.
 */
export function Index<T>(props: {
  each: Each<T>;
  fallback?: Renderable;
  children: (item: Accessor<T>, index: number) => Renderable;
}): Renderable {
  const row = untrack(() => props.children);
  return indexArray<T, Renderable>(
    () => checkValue(props.each, 'Index'),
    (item, index) => settle(row(item, index)),
    { fallback: () => live(() => props.fallback) },
  );
}
