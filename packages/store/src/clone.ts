import { isPlain, type Raw } from './proxy.js';

/** Copies plain objects and arrays, the data a store tracks; anything else is shared. */
export function copy<T>(value: T, seen = new Map<object, unknown>()): T {
  if (!isPlain(value)) return value;
  let result = seen.get(value) as Raw | undefined;
  if (result === undefined) {
    result = (Array.isArray(value) ? new Array(value.length) : Object.create(Object.getPrototypeOf(value))) as Raw;
    seen.set(value, result);
    for (const key of Object.keys(value)) {
      Object.defineProperty(result, key, {
        value: copy((value as Raw)[key], seen),
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return result as T;
}
