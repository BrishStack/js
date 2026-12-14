import { runUpdates } from '@brishstack/signals/internal';
import { isPlain, isWrappable, ownValue, rawOf, setProperty, type Raw } from './proxy.js';

const hasOwn = Object.hasOwn;
const isArray = Array.isArray;

/** Options of `reconcile`. */
export interface ReconcileOptions {
  /** The property that identifies array items (default `"id"`). */
  key?: string;
  /** Keep keys that the new data does not have, merging nested objects (default `false`). */
  merge?: boolean;
}

/**
 * One reconcile run. Input values are only read (a store proxy in the input is
 * read through its raw object, without tracking); every write goes through
 * `setProperty`, the store setter's own write primitive.
 *
 * Cycles: `inputs`/`targets` are the input objects being diffed or copied on the
 * current path and the raw objects they go into. An input object met again below
 * itself is a cycle: its raw counterpart is stored there, so the state gets the
 * same cycle, and the walk stops.
 */
class Reconciler {
  private readonly inputs: object[] = [];
  private readonly targets: Raw[] = [];

  constructor(
    private readonly key: string,
    private readonly merge: boolean,
  ) {}

  /** The item's own key value, or undefined for keyless values (`null` counts as keyless). */
  private keyOf(value: unknown): unknown {
    if (typeof value !== 'object' || value === null || isArray(value) || !hasOwn(value, this.key)) return undefined;
    const k: unknown = (value as Raw)[this.key];
    return k === null ? undefined : k;
  }

  /** The raw object that the input object `value` goes into, if `value` is on the current path. */
  private cycleTarget(value: unknown): Raw | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const inputs = this.inputs;
    for (let i = inputs.length - 1; i >= 0; i--) if (inputs[i] === value) return this.targets[i];
    return undefined;
  }

  /**
   * True when `prev` (in the state) can take `next`'s content in place: both plain
   * objects or both arrays, `prev` not frozen, and objects with the same key value
   * (or both without one).
   */
  canDiff(prev: unknown, next: unknown): prev is Raw {
    if (!isWrappable(prev) || !isPlain(next)) return false;
    const array = isArray(next);
    return array === isArray(prev) && (array || this.keyOf(prev) === this.keyOf(next));
  }

  /** Put input `next` at `parent[key]`, reusing `old` (an object of the state) if it matches. */
  private place(parent: Raw, key: PropertyKey, old: unknown, next: unknown): void {
    if (old === next) {
      setProperty(parent, key, old);
      return;
    }
    const cyclic = this.cycleTarget(next);
    if (cyclic !== undefined) {
      setProperty(parent, key, cyclic);
    } else if (this.canDiff(old, next)) {
      setProperty(parent, key, old);
      this.diff(old, next as Raw);
    } else {
      setProperty(parent, key, this.copy(next));
    }
  }

  /** Bring `prev` (in the state) up to `next` (input of the same kind), in place. */
  diff(prev: Raw, next: Raw): void {
    this.inputs.push(next);
    this.targets.push(prev);
    if (isArray(next)) this.diffArray(prev, next as unknown[]);
    else this.diffObject(prev, next);
    this.inputs.pop();
    this.targets.pop();
  }

  private diffObject(prev: Raw, next: Raw): void {
    // for...in with own-key checks: no key arrays are allocated, inherited names are skipped.
    for (const k in next) {
      if (!hasOwn(next, k)) continue;
      const value = input(next[k]);
      // Only own values of the state: `constructor` or `__proto__` are never walked into.
      const old = ownValue(prev, k);
      if (old !== value) this.place(prev, k, old, value);
    }
    if (this.merge) return;
    for (const k in prev) {
      if (hasOwn(prev, k) && !hasOwn(next, k)) setProperty(prev, k, undefined);
    }
  }

  /**
   * Solid's keyed array reconcile: a common prefix and suffix are matched in place;
   * the middle uses a key → index map (items with the same key keep their object, in
   * order of appearance for duplicate keys); keyless items match by position.
   */
  private diffArray(parent: Raw, next: unknown[]): void {
    const prev = parent as unknown as unknown[];
    const nextLength = next.length;
    let start = 0;
    const min = Math.min(prev.length, nextLength);
    for (; start < min; start++) {
      const p = prev[start];
      const n = input(next[start]);
      if (p === n) continue;
      if (!this.canDiff(p, n) || this.cycleTarget(n) !== undefined) break;
      this.diff(p, n as Raw);
    }

    // Old items to reuse, by new index (allocated only when something is moved or removed).
    let temp: unknown[] | null = null;
    let end = prev.length - 1;
    let newEnd = nextLength - 1;
    for (; end >= start && newEnd >= start; end--, newEnd--) {
      const p = prev[end];
      const n = input(next[newEnd]);
      if (p !== n) {
        const k = this.keyOf(p);
        if (k === undefined || k !== this.keyOf(n)) break;
      }
      (temp ??= new Array<unknown>(nextLength))[newEnd] = p;
    }

    if (start > newEnd || start > end) {
      // Only insertions or only removals in the middle.
      let j = start;
      for (; j <= newEnd; j++) this.place(parent, j, undefined, input(next[j]));
      for (; j < nextLength; j++) this.place(parent, j, temp![j], input(next[j]));
      if (prev.length > nextLength) setProperty(parent, 'length', nextLength);
      return;
    }

    temp ??= new Array<unknown>(nextLength);
    const indices = new Map<unknown, number>();
    const nextIndex = new Array<number>(newEnd + 1);
    for (let j = newEnd; j >= start; j--) {
      const k = this.keyOf(input(next[j]));
      if (k === undefined) continue;
      nextIndex[j] = indices.get(k) ?? -1;
      indices.set(k, j);
    }
    for (let i = start; i <= end; i++) {
      const p = prev[i];
      const k = this.keyOf(p);
      if (k === undefined) continue;
      const j = indices.get(k);
      if (j !== undefined && j !== -1) {
        temp[j] = p;
        indices.set(k, nextIndex[j]!);
      }
    }
    for (let j = start; j < nextLength; j++) {
      const n = input(next[j]);
      if (j in temp) {
        this.place(parent, j, temp[j], n);
      } else {
        // Position matching: `prev[j]` is still the old item here (writes go in index order).
        const old = j <= end ? prev[j] : undefined;
        this.place(parent, j, this.keyOf(old) === undefined ? old : undefined, n);
      }
    }
    if (prev.length > nextLength) setProperty(parent, 'length', nextLength);
  }

  /** A fresh store copy of input `value`: plain objects and arrays are copied deeply, the rest is kept. */
  copy(value: unknown): unknown {
    if (!isPlain(value)) return value;
    const cyclic = this.cycleTarget(value);
    if (cyclic !== undefined) return cyclic;
    const array = isArray(value);
    const out: Raw = array
      ? ([] as unknown as Raw)
      : getPrototypeOf(value) === null
        ? (Object.create(null) as Raw)
        : {};
    this.inputs.push(value);
    this.targets.push(out);
    if (array) {
      const length = (value as unknown as unknown[]).length;
      for (let i = 0; i < length; i++) setProperty(out, i, this.copy(input(value[i])));
      setProperty(out, 'length', length);
    } else {
      for (const k in value) {
        if (hasOwn(value, k)) setProperty(out, k, this.copy(input(value[k])));
      }
    }
    this.inputs.pop();
    this.targets.pop();
    return out;
  }
}

const getPrototypeOf = Object.getPrototypeOf;

/** An input value, read through its raw object if it is a store proxy. */
function input(value: unknown): unknown {
  return rawOf(value) ?? value;
}

/**
 * Diff new data into a store, keeping object identities where they match:
 * `setState(reconcile(data))`, or at a path, `setState('items', reconcile(items))`.
 *
 * - Arrays follow the new data exactly (items, order, length). Items are matched by
 *   `options.key` (default `"id"`); a kept item keeps its object (so its proxy, and
 *   the rows of a keyed `mapArray`/`For`) and only its changed fields notify. Items
 *   without the key match by position. Primitives replace.
 * - Objects are diffed key by key; an object whose key value differs from the old one
 *   is a different entity and replaces it.
 * - `merge: false` (default): the state becomes exactly the new data (keys missing from
 *   it are deleted) while matched objects keep their identity.
 *   `merge: true`: keys missing from the new data are kept and nested objects are
 *   merged; an explicit `undefined` still deletes, as in a `setState` patch.
 * - Equal data notifies nothing.
 * - Only string keys are reconciled: symbol keys of the new data are not copied, and
 *   symbol keys of the state are left as they are (also with `merge: false`).
 *
 * The input is only read, never mutated (frozen data is fine), and never stored:
 * new items and values are inserted as deep plain copies, so later changes to the
 * input do not reach the store and later writes to the store do not reach the input.
 * (This differs from `setState(value)`, which stores `value` itself.) Values that are
 * not plain objects or arrays (class instances, `Map`, functions) are stored as is.
 * Store proxies in the input are read through their raw objects. Cyclic input is
 * reproduced as the same cycle in the state; an object shared at several places of
 * the input (not a cycle) is copied once per place. An object shared at several places
 * of the state is diffed at each of them, so it ends up holding the last of the
 * corresponding values of the input.
 *
 * Typed as Solid's `reconcile<T extends U, U>`: `U` is the state at the setter's path
 * and `T` the data, so inline literal data checks against the state's type.
 *
 * Returns the state it was given, so `setState` merges nothing more. A root that
 * cannot take the new data in place (a different kind) gets a copy instead. It must be
 * given the setter's raw state: a store proxy (or a draft) is refused with a `TypeError`,
 * so read-only access to a store cannot be turned into a write.
 */
export function reconcile<T extends U, U = T>(value: T, options?: ReconcileOptions): (state: U) => T {
  return (state) => {
    const reconciler = new Reconciler(options?.key ?? 'id', options?.merge ?? false);
    const next = input(value);
    // The setter passes raw objects; a store proxy is read-only, so writing through one is refused.
    if (rawOf(state) !== undefined) {
      throw new TypeError('reconcile(value) is passed to setState: it cannot write through a store proxy or draft');
    }
    const prev: unknown = state;
    // The root is always diffed in place when the kinds match, whatever its key.
    if (prev === next) return state as T;
    if (!isWrappable(prev) || !isPlain(next) || isArray(prev) !== isArray(next)) return reconciler.copy(next) as T;
    runUpdates(() => reconciler.diff(prev, next));
    return state as T;
  };
}
