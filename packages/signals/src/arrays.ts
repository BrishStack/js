import { createOwnerNode, dispatchError, disposeNode } from './core/ownership.js';
import type { OwnerNode } from './core/types.js';
import { getOwner, onCleanup, runWithOwner } from './owner.js';
import { memo, signal, untrack } from './signal.js';
import { $TRACK } from './track.js';
import type { Accessor, Setter } from './types.js';

type ListInput<T> = readonly T[] | undefined | null | false;
type Failure = { err: unknown };

const EMPTY: readonly never[] = [];

/** Dispose `node`, keeping the first unhandled cleanup error in `failure` instead of throwing. */
function disposeInto(node: OwnerNode, failure: Failure | null): Failure | null {
  try {
    disposeNode(node);
  } catch (err) {
    return failure ?? { err };
  }
  return failure;
}

/** Dispose `node` after another error; its own cleanup errors are dropped (the first error is reported). */
function disposeQuietly(node: OwnerNode): void {
  try {
    disposeNode(node);
  } catch {
    // Dropped: the error that caused this disposal is the one reported.
  }
}

/** Run `fn` in a new row owner under `parent`; on a throw the owner is disposed and the error rethrown. */
function runInRow<U>(parent: OwnerNode | null, fn: () => U, rows: (OwnerNode | null)[], at: number): U {
  const node = createOwnerNode(parent);
  rows[at] = node;
  try {
    return runWithOwner(node, fn);
  } catch (err) {
    rows[at] = null;
    disposeQuietly(node);
    throw err;
  }
}

/**
 * The memo behind `mapArray` and `indexArray`. `reconcile` brings the rows up to date
 * with `items` and returns them. When it fails after it has already changed the rows,
 * it first commits a consistent state (only live rows) and then calls `fail`:
 *
 * - a handler (`catchError`) around the `mapArray` call takes the error, and this read
 *   returns the live rows;
 * - otherwise the error is thrown to the reader. The memo keeps its previous value (which
 *   may hold disposed rows) and stays subscribed, so a plain `stale` flag makes the
 *   accessor return the live rows instead until the memo next runs successfully. Nothing
 *   reactive is written from inside the memo's own run.
 */
function listMemo<T, U>(
  list: Accessor<ListInput<T>>,
  owner: OwnerNode | null,
  reconcile: (items: readonly T[], fail: (err: unknown) => U[]) => U[],
  current: () => U[],
): Accessor<U[]> {
  let stale = false;
  let input: readonly T[] = EMPTY;
  const fail = (err: unknown): U[] => {
    let handled = false;
    try {
      handled = dispatchError(owner, err);
    } catch (next) {
      // Every handler rethrew: the last error is the one the reader gets.
      err = next;
    }
    if (handled) return current();
    stale = true;
    throw err;
  };
  const run = (): U[] => reconcile(input, fail);
  const read = memo(() => {
    input = list() || EMPTY;
    // Subscribe to in-place changes of a store array (one node); a miss on a plain array.
    void (input as { readonly [$TRACK]?: unknown })[$TRACK];
    const rows = untrack(run);
    input = EMPTY;
    stale = false;
    return rows;
  });
  return () => {
    const rows = read();
    return stale ? current() : rows;
  };
}

/**
 * Map a reactive list to rows, one row per item (by identity, or by `options.key`).
 *
 * - `mapFn` runs untracked, once per item, inside the row's own owner (a child of the
 *   owner current when `mapArray` was called, so context and error handlers apply). The
 *   row is disposed when its item leaves the list or that owner is disposed.
 * - Reordering reuses rows without calling `mapFn`; the returned array keeps the same
 *   row values. When nothing moved, the previous array is returned (no notification).
 * - `index` is created only when `mapFn` declares a second parameter, and is updated
 *   when the row moves.
 * - With `key`, a new object whose key matches an existing row reuses that row; the row
 *   keeps the item it was created with (use a store with `reconcile`, or `indexArray`, to
 *   see the new object). Duplicate items or keys each get their own row.
 * - `undefined`, `null`, `false` and `[]` give `[]`, or `[fallback()]` when a fallback is
 *   given (in its own owner, disposed when items arrive).
 * - Leaving rows (and the fallback) are disposed before new rows are created, so a new
 *   row can take over what a leaving one held (a registry entry, a lock, focus).
 *
 * Errors. A throwing `key` function changes nothing. When `mapFn` (or the fallback)
 * throws, the leaving rows are already disposed, so the update cannot be undone; instead
 * the failing row and the rows created earlier in the same update are disposed, and the
 * state becomes the surviving rows: the kept rows, in the order of the failed list (their
 * `index` updated). Unhandled cleanup errors of leaving rows are treated the same way,
 * after the update completes. The error goes to a `catchError` around the `mapArray`
 * call (that read then returns the surviving rows) or else is thrown to the reader (the
 * next read returns the surviving rows, without retrying the failed list). The fallback
 * is not shown for an empty set of survivors. The next list change reconciles against
 * the survivors as usual, for direct readers and for effects alike; this includes the
 * same array mutated in place and re-sent through an `equals: false` signal.
 */
export function mapArray<T, U>(
  list: Accessor<ListInput<T>>,
  mapFn: (item: T, index: Accessor<number>) => U,
  options?: { key?: (item: T, index: number) => unknown; fallback?: Accessor<U> },
): Accessor<U[]> {
  const owner = getOwner() as OwnerNode | null;
  const keyFn = options?.key;
  const fallback = options?.fallback;
  const hasIndex = mapFn.length > 1;

  // Current rows, by position. `keys` holds the items themselves when there is no key fn.
  let len = 0;
  let mapped: U[] = [];
  let keys: unknown[] = [];
  let owners: (OwnerNode | null)[] = [];
  let setters: (Setter<number> | null)[] = [];
  let fallbackOwner: OwnerNode | null = null;
  // Spare buffers, swapped with the current ones on each update.
  let nextKeys: unknown[] = [];
  let nextOwners: (OwnerNode | null)[] = [];
  let nextSetters: (Setter<number> | null)[] = [];
  // With a key fn: the items of the update in progress (the keys go to `nextKeys`).
  const nextItems: T[] = [];
  // Scratch for the middle section: key → first new position, the next position with the
  // same key, and for each new position the old position it takes (-1: a new row).
  const positions = new Map<unknown, number>();
  const chain: number[] = [];
  const sources: number[] = [];
  const removed: number[] = [];

  let rowItem: T;
  let rowIndex = 0;
  const runMapper = (): U => {
    if (!hasIndex) return (mapFn as (item: T) => U)(rowItem);
    const [index, setIndex] = signal(rowIndex);
    nextSetters[rowIndex] = setIndex;
    return mapFn(rowItem, index);
  };
  const runFallback = (): U => fallback!();
  const fallbackSlot: (OwnerNode | null)[] = [null];
  function createFallback(): U {
    const value = runInRow(owner, runFallback, fallbackSlot, 0);
    fallbackOwner = fallbackSlot[0]!;
    fallbackSlot[0] = null;
    return value;
  }

  function createRow(item: T, at: number): U {
    rowItem = item;
    rowIndex = at;
    return runInRow(owner, runMapper, nextOwners, at);
  }

  /** Make the spare buffers (filled up to `newLen`) current. */
  function swapBuffers(newLen: number): void {
    nextOwners.length = newLen;
    const spareOwners = owners;
    owners = nextOwners;
    nextOwners = spareOwners;
    if (hasIndex) {
      nextSetters.length = newLen;
      const spareSetters = setters;
      setters = nextSetters;
      nextSetters = spareSetters;
    }
    nextKeys.length = newLen;
    const spareKeys = keys;
    keys = nextKeys;
    nextKeys = spareKeys;
  }

  /**
   * After a failed update: keep only the rows that were reused (prefix, suffix and matched
   * middle rows), in their new order. Removed and newly created rows are already disposed.
   */
  function keepSurvivors(newLen: number, start: number, end: number, newEnd: number): void {
    const shift = newLen - len;
    const kept: U[] = [];
    let n = 0;
    for (let k = 0; k < newLen; k++) {
      const i = k < start ? k : k > newEnd ? k - shift : start > end ? -1 : sources[k - start]!;
      if (i < 0) continue;
      kept.push(mapped[i]!);
      nextOwners[n] = owners[i]!;
      nextKeys[n] = keys[i];
      if (hasIndex) nextSetters[n] = setters[i]!;
      n++;
    }
    swapBuffers(n);
    if (hasIndex) for (let p = 0; p < n; p++) setters[p]!(p);
    len = n;
    mapped = kept;
  }

  function reconcile(items: readonly T[], fail: (err: unknown) => U[]): U[] {
    const newLen = items.length;
    let failure: Failure | null = null;

    if (newLen === 0) {
      if (len === 0 && (fallbackOwner !== null || fallback === undefined)) return mapped;
      for (let i = 0; i < len; i++) failure = disposeInto(owners[i]!, failure);
      len = 0;
      keys.length = 0;
      owners.length = 0;
      setters.length = 0;
      nextKeys.length = 0;
      nextOwners.length = 0;
      nextSetters.length = 0;
      mapped = [];
      if (fallback !== undefined) {
        try {
          mapped = [createFallback()];
        } catch (err) {
          failure ??= { err };
        }
      }
      return failure === null ? mapped : fail(failure.err);
    }

    // Snapshot the items (and keys) first: a mapFn may write the list it maps, and
    // the rows must stay in step with the items they were created for.
    let snapshot = nextKeys as T[];
    if (keyFn !== undefined) {
      snapshot = nextItems;
      for (let j = 0; j < newLen; j++) nextKeys[j] = keyFn((nextItems[j] = items[j]!), j);
      nextItems.length = newLen;
    } else {
      for (let j = 0; j < newLen; j++) nextKeys[j] = items[j];
    }
    nextKeys.length = newLen;
    const newKeys: readonly unknown[] = nextKeys;

    // Common prefix and suffix.
    const min = Math.min(len, newLen);
    let start = 0;
    while (start < min && keys[start] === newKeys[start]) start++;
    let end = len - 1;
    let newEnd = newLen - 1;
    while (end >= start && newEnd >= start && keys[end] === newKeys[newEnd]) {
      end--;
      newEnd--;
    }
    if (start > end && start > newEnd) {
      nextItems.length = 0;
      return mapped;
    }

    // Match the middle: old [start, end] against new [start, newEnd].
    const middle = newEnd - start + 1;
    let removedCount = 0;
    if (start > end) {
      // Insertion only.
      for (let j = 0; j < middle; j++) sources[j] = -1;
    } else if (start > newEnd) {
      // Removal only.
      for (let i = start; i <= end; i++) removed[removedCount++] = i;
    } else if (
      end === newEnd &&
      middle >= 2 &&
      keys[start] === newKeys[newEnd] &&
      keys[end] === newKeys[start] &&
      sameRange(keys, newKeys, start + 1, end - 1)
    ) {
      // Two items swapped.
      sources[0] = end;
      for (let j = 1; j < middle - 1; j++) sources[j] = start + j;
      sources[middle - 1] = start;
    } else {
      // Keys to positions. Equal keys are chained in order so duplicates each keep a row.
      for (let j = newEnd; j >= start; j--) {
        const key = newKeys[j];
        const first = positions.get(key);
        chain[j - start] = first === undefined ? -1 : first;
        positions.set(key, j);
        sources[j - start] = -1;
      }
      for (let i = start; i <= end; i++) {
        const key = keys[i];
        const j = positions.get(key);
        if (j !== undefined && j !== -1) {
          sources[j - start] = i;
          positions.set(key, chain[j - start]!);
        } else {
          removed[removedCount++] = i;
        }
      }
      positions.clear();
    }

    // Dispose the leaving rows and the fallback first.
    for (let r = 0; r < removedCount; r++) {
      const i = removed[r]!;
      failure = disposeInto(owners[i]!, failure);
      owners[i] = null;
      if (hasIndex) setters[i] = null;
    }
    if (fallbackOwner !== null) {
      failure = disposeInto(fallbackOwner, failure);
      fallbackOwner = null;
    }

    // Build the new rows.
    const next = new Array<U>(newLen);
    const shift = newLen - len;
    nextOwners.length = newLen;
    if (hasIndex) nextSetters.length = newLen;
    for (let j = 0; j < start; j++) {
      next[j] = mapped[j]!;
      nextOwners[j] = owners[j]!;
      if (hasIndex) nextSetters[j] = setters[j]!;
    }
    for (let j = newEnd + 1; j < newLen; j++) {
      const i = j - shift;
      next[j] = mapped[i]!;
      nextOwners[j] = owners[i]!;
      if (hasIndex) nextSetters[j] = setters[i]!;
    }
    let j = start;
    try {
      for (; j <= newEnd; j++) {
        const i = start > end ? -1 : sources[j - start]!;
        if (i >= 0) {
          next[j] = mapped[i]!;
          nextOwners[j] = owners[i]!;
          if (hasIndex) nextSetters[j] = setters[i]!;
        } else {
          next[j] = createRow(snapshot[j]!, j);
        }
      }
    } catch (err) {
      rowItem = undefined as T;
      nextItems.length = 0;
      for (let k = start; k < j; k++) {
        if (start > end || sources[k - start] === -1) disposeQuietly(nextOwners[k]!);
      }
      keepSurvivors(newLen, start, end, newEnd);
      return fail(failure === null ? err : failure.err);
    }
    rowItem = undefined as T;
    nextItems.length = 0;

    // Commit.
    if (hasIndex) {
      if (start <= end) {
        for (let k = start; k <= newEnd; k++) {
          const i = sources[k - start]!;
          if (i >= 0 && i !== k) nextSetters[k]!(k);
        }
      }
      if (shift !== 0) for (let k = newEnd + 1; k < newLen; k++) nextSetters[k]!(k);
    }
    swapBuffers(newLen);
    len = newLen;
    mapped = next;
    return failure === null ? mapped : fail(failure.err);
  }

  onCleanup(() => {
    // The rows are children of the owner and are disposed with it; drop the references.
    len = 0;
    mapped = [];
    keys = [];
    owners = [];
    setters = [];
    nextKeys = [];
    nextOwners = [];
    nextSetters = [];
    nextItems.length = 0;
    fallbackOwner = null;
  });

  return listMemo(list, owner, reconcile, () => mapped);
}

function sameRange(a: readonly unknown[], b: readonly unknown[], from: number, to: number): boolean {
  for (let k = from; k <= to; k++) if (a[k] !== b[k]) return false;
  return true;
}

/**
 * Map a reactive list to rows, one row per position. `mapFn` gets an accessor for the
 * item at its position and the position itself; it runs untracked, once per position,
 * inside the row's own owner (as in `mapArray`). A changed item updates the row's
 * accessor and keeps the row; shrinking disposes only the trailing rows; growing calls
 * `mapFn` only for the new positions. Empty input and the fallback work as in
 * `mapArray`, and leaving rows (or the fallback) are disposed before new ones are
 * created. If `mapFn` throws while growing, the rows created by that update are disposed
 * and the existing rows keep their previous items; the error is reported as in
 * `mapArray` (the surviving rows are the existing ones; a fallback disposed by the
 * failed update is not re-created).
 */
export function indexArray<T, U>(
  list: Accessor<ListInput<T>>,
  mapFn: (item: Accessor<T>, index: number) => U,
  options?: { fallback?: Accessor<U> },
): Accessor<U[]> {
  const owner = getOwner() as OwnerNode | null;
  const fallback = options?.fallback;

  let len = 0;
  let mapped: U[] = [];
  let owners: (OwnerNode | null)[] = [];
  let setters: Setter<T>[] = [];
  let fallbackOwner: OwnerNode | null = null;

  let rowItem: T;
  let rowIndex = 0;
  const runMapper = (): U => {
    const [item, setItem] = signal(rowItem);
    setters[rowIndex] = setItem;
    return mapFn(item, rowIndex);
  };
  const runFallback = (): U => fallback!();
  const fallbackSlot: (OwnerNode | null)[] = [null];
  function createFallback(): U {
    const value = runInRow(owner, runFallback, fallbackSlot, 0);
    fallbackOwner = fallbackSlot[0]!;
    fallbackSlot[0] = null;
    return value;
  }

  function reconcile(items: readonly T[], fail: (err: unknown) => U[]): U[] {
    const newLen = items.length;
    let failure: Failure | null = null;

    if (newLen === 0) {
      if (len === 0 && (fallbackOwner !== null || fallback === undefined)) return mapped;
      for (let i = 0; i < len; i++) failure = disposeInto(owners[i]!, failure);
      len = 0;
      owners.length = 0;
      setters.length = 0;
      mapped = [];
      if (fallback !== undefined) {
        try {
          mapped = [createFallback()];
        } catch (err) {
          failure ??= { err };
        }
      }
      return failure === null ? mapped : fail(failure.err);
    }

    // Dispose the trailing rows (when shrinking) and the fallback first.
    let next = mapped;
    if (newLen < len) {
      for (let i = newLen; i < len; i++) failure = disposeInto(owners[i]!, failure);
      owners.length = newLen;
      setters.length = newLen;
      next = mapped.slice(0, newLen);
    }
    if (fallbackOwner !== null) {
      failure = disposeInto(fallbackOwner, failure);
      fallbackOwner = null;
    }

    if (newLen > len) {
      next = new Array<U>(newLen);
      for (let i = 0; i < len; i++) next[i] = mapped[i]!;
      let j = len;
      try {
        for (; j < newLen; j++) {
          rowItem = items[j]!;
          rowIndex = j;
          next[j] = runInRow(owner, runMapper, owners, j);
        }
      } catch (err) {
        rowItem = undefined as T;
        for (let k = len; k < j; k++) disposeQuietly(owners[k]!);
        owners.length = len;
        setters.length = len;
        // The existing rows survive unchanged; a fallback shown before was disposed.
        if (len === 0) mapped = [];
        return fail(failure === null ? err : failure.err);
      }
      rowItem = undefined as T;
    }

    // Update the kept positions. A function item is wrapped so the setter stores it as a value.
    const kept = Math.min(len, newLen);
    for (let i = 0; i < kept; i++) {
      const item = items[i]!;
      if (typeof item === 'function') setters[i]!(() => item);
      else setters[i]!(item);
    }
    len = newLen;
    mapped = next;
    return failure === null ? mapped : fail(failure.err);
  }

  onCleanup(() => {
    len = 0;
    mapped = [];
    owners = [];
    setters = [];
    fallbackOwner = null;
  });

  return listMemo(list, owner, reconcile, () => mapped);
}
