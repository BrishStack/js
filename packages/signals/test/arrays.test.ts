import { describe, expect, test } from 'vitest';
import { indexArray, mapArray } from '../src/arrays.js';
import { catchError, createContext, createRoot, onCleanup, useContext } from '../src/owner.js';
import { effect, signal } from '../src/signal.js';
import { $TRACK } from '../src/track.js';
import { createUniqueId } from '../src/utils.js';
import { isTracking } from '../src/core/runtime.js';
import type { Accessor } from '../src/types.js';

type List<T> = readonly T[] | undefined | null | false;

interface Row<T> {
  item: T;
  index: Accessor<number> | undefined;
}

/** A mapArray under a root that logs mapFn calls and row cleanups. */
function setupMap<T>(initial: List<T>, options?: { key?: (item: T, index: number) => unknown; withIndex?: boolean }) {
  const [list, setList] = signal<List<T>>(initial);
  const created: T[] = [];
  const cleaned: T[] = [];
  let dispose!: () => void;
  const mapped = createRoot((d) => {
    dispose = d;
    const mapFn =
      options?.withIndex === true
        ? (item: T, index: Accessor<number>): Row<T> => {
            created.push(item);
            onCleanup(() => cleaned.push(item));
            return { item, index };
          }
        : (item: T): Row<T> => {
            created.push(item);
            onCleanup(() => cleaned.push(item));
            return { item, index: undefined };
          };
    return mapArray<T, Row<T>>(list, mapFn, options?.key ? { key: options.key } : undefined);
  });
  const items = () => mapped().map((row) => row.item);
  return { list, setList, mapped, items, created, cleaned, dispose: () => dispose() };
}

const a = { id: 'a' };
const b = { id: 'b' };
const c = { id: 'c' };
const d = { id: 'd' };
const e = { id: 'e' };

describe('mapArray', () => {
  test('mapArray: reordering moves rows without calling mapFn again', () => {
    const t = setupMap([a, b, c, d]);
    expect(t.items()).toEqual([a, b, c, d]);
    expect(t.created).toEqual([a, b, c, d]);
    t.setList([d, b, a, c]);
    expect(t.items()).toEqual([d, b, a, c]);
    t.setList([c, a, d, b]);
    expect(t.items()).toEqual([c, a, d, b]);
    expect(t.created).toEqual([a, b, c, d]);
    expect(t.cleaned).toEqual([]);
  });

  test('mapArray: reorder keeps row identity (the same returned objects)', () => {
    const t = setupMap([a, b, c]);
    const [ra, rb, rc] = t.mapped();
    t.setList([c, a, b]);
    const after = t.mapped();
    expect(after[0]).toBe(rc);
    expect(after[1]).toBe(ra);
    expect(after[2]).toBe(rb);
  });

  test('mapArray: an unchanged list (new reference, same items) returns the previous array', () => {
    const t = setupMap([a, b]);
    const first = t.mapped();
    t.setList([a, b]);
    expect(t.mapped()).toBe(first);
    expect(t.created).toEqual([a, b]);
  });

  test('mapArray: removed items run their cleanups, kept items do not', () => {
    const t = setupMap([a, b, c, d, e]);
    t.mapped();
    t.setList([a, c, e]);
    expect(t.items()).toEqual([a, c, e]);
    expect(t.cleaned).toEqual([b, d]);
    t.dispose();
    expect(t.cleaned.slice(2).sort((x, y) => x.id.localeCompare(y.id))).toEqual([a, c, e]);
    expect(t.cleaned).toHaveLength(5);
  });

  test('mapArray: remove from the front and from the middle', () => {
    const t = setupMap([a, b, c, d, e]);
    const rows = t.mapped();
    t.setList([b, c, d, e]);
    expect(t.items()).toEqual([b, c, d, e]);
    expect(t.cleaned).toEqual([a]);
    t.setList([b, e]);
    expect(t.items()).toEqual([b, e]);
    expect(t.cleaned).toEqual([a, c, d]);
    expect(t.mapped()[0]).toBe(rows[1]);
    expect(t.mapped()[1]).toBe(rows[4]);
    expect(t.created).toEqual([a, b, c, d, e]);
  });

  test('mapArray: remove from the end and append', () => {
    const t = setupMap([a, b, c]);
    t.mapped();
    t.setList([a, b]);
    expect(t.items()).toEqual([a, b]);
    expect(t.cleaned).toEqual([c]);
    t.setList([a, b, d, e]);
    expect(t.items()).toEqual([a, b, d, e]);
    expect(t.created).toEqual([a, b, c, d, e]);
  });

  test('mapArray: insert at the front and in the middle', () => {
    const t = setupMap([a, b], { withIndex: true });
    t.mapped();
    t.setList([c, a, b]);
    expect(t.items()).toEqual([c, a, b]);
    expect(t.mapped().map((row) => row.index!())).toEqual([0, 1, 2]);
    t.setList([c, a, d, b]);
    expect(t.items()).toEqual([c, a, d, b]);
    expect(t.mapped().map((row) => row.index!())).toEqual([0, 1, 2, 3]);
    expect(t.created).toEqual([a, b, c, d]);
    expect(t.cleaned).toEqual([]);
  });

  test('mapArray: swap two items', () => {
    const t = setupMap([a, b, c, d, e], { withIndex: true });
    const rows = t.mapped();
    t.setList([a, d, c, b, e]);
    const after = t.mapped();
    expect(after.map((row) => row.item)).toEqual([a, d, c, b, e]);
    expect(after[1]).toBe(rows[3]);
    expect(after[3]).toBe(rows[1]);
    expect(after[2]).toBe(rows[2]);
    expect(after.map((row) => row.index!())).toEqual([0, 1, 2, 3, 4]);
    expect(t.created).toEqual([a, b, c, d, e]);
    expect(t.cleaned).toEqual([]);
  });

  test('mapArray: replacing the whole list disposes every old row and maps every new item', () => {
    const t = setupMap([a, b]);
    t.mapped();
    t.setList([c, d, e]);
    expect(t.items()).toEqual([c, d, e]);
    expect(t.created).toEqual([a, b, c, d, e]);
    expect(t.cleaned).toEqual([a, b]);
  });

  test('mapArray: a mixed reorder with insertions and removals', () => {
    const t = setupMap([a, b, c, d], { withIndex: true });
    const [ra, , rc, rd] = t.mapped();
    t.setList([d, e, a, c]);
    const after = t.mapped();
    expect(after.map((row) => row.item)).toEqual([d, e, a, c]);
    expect(after[0]).toBe(rd);
    expect(after[2]).toBe(ra);
    expect(after[3]).toBe(rc);
    expect(after.map((row) => row.index!())).toEqual([0, 1, 2, 3]);
    expect(t.created).toEqual([a, b, c, d, e]);
    expect(t.cleaned).toEqual([b]);
  });

  test('mapArray: the index accessor updates on reorder', () => {
    const t = setupMap([a, b, c], { withIndex: true });
    const [ra, rb, rc] = t.mapped();
    const seen: number[] = [];
    effect(() => {
      seen.push(rc!.index!());
    });
    expect([ra!.index!(), rb!.index!(), rc!.index!()]).toEqual([0, 1, 2]);
    t.setList([c, b, a]);
    t.mapped();
    expect([ra!.index!(), rb!.index!(), rc!.index!()]).toEqual([2, 1, 0]);
    expect(seen).toEqual([2, 0]);
    t.setList([b, c]);
    t.mapped();
    expect([rb!.index!(), rc!.index!()]).toEqual([0, 1]);
    expect(seen).toEqual([2, 0, 1]);
  });

  test('mapArray: the index accessor is only created when mapFn declares it', () => {
    const t = setupMap([a, b]);
    expect(t.mapped().map((row) => row.index)).toEqual([undefined, undefined]);
    const lengths: number[] = [];
    const [list] = signal([a]);
    const mapped = mapArray(list, (...args: unknown[]) => {
      lengths.push(args.length);
      return 0;
    });
    mapped();
    const mapped2 = mapArray(list, (_item: unknown, i: Accessor<number>) => {
      lengths.push(typeof i === 'function' ? 2 : 0);
      return 0;
    });
    mapped2();
    expect(lengths).toEqual([1, 2]);
  });

  test('mapArray with key reuses a row when the item is a new object with the same key', () => {
    const t = setupMap<{ id: string; v: number }>(
      [
        { id: 'a', v: 1 },
        { id: 'b', v: 1 },
      ],
      { key: (item) => item.id },
    );
    const [ra, rb] = t.mapped();
    t.setList([
      { id: 'b', v: 2 },
      { id: 'a', v: 2 },
      { id: 'c', v: 2 },
    ]);
    const after = t.mapped();
    expect(after[0]).toBe(rb);
    expect(after[1]).toBe(ra);
    // The reused row keeps the item it was created with: keyed rows are not updated with the new object.
    expect(after.map((row) => [row.item.id, row.item.v])).toEqual([
      ['b', 1],
      ['a', 1],
      ['c', 2],
    ]);
    expect(t.created.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(t.cleaned).toEqual([]);
    t.setList([{ id: 'c', v: 3 }]);
    expect(t.items().map((item) => [item.id, item.v])).toEqual([['c', 2]]);
    expect(t.cleaned.map((item) => item.id)).toEqual(['b', 'a']);
  });

  test('mapArray: duplicate items each get their own row', () => {
    const t = setupMap([a, a, b, a]);
    const rows = t.mapped();
    expect(t.created).toEqual([a, a, b, a]);
    expect(new Set(rows).size).toBe(4);
    t.setList([b, a, a, a]);
    const after = t.mapped();
    expect(after.map((row) => row.item)).toEqual([b, a, a, a]);
    expect(new Set(after)).toEqual(new Set(rows));
    expect(t.created).toHaveLength(4);
    t.setList([a, b]);
    expect(t.items()).toEqual([a, b]);
    expect(t.cleaned).toEqual([a, a]);
    t.setList([a, b, a, a]);
    expect(t.items()).toEqual([a, b, a, a]);
    expect(t.created).toEqual([a, a, b, a, a, a]);
    // Duplicate primitives too.
    const p = setupMap([1, 1, 2]);
    p.mapped();
    p.setList([2, 1, 1, 1]);
    expect(p.items()).toEqual([2, 1, 1, 1]);
    expect(p.created).toEqual([1, 1, 2, 1]);
  });

  test('mapArray: mutating the array in place and writing it back (new reference) updates correctly', () => {
    const t = setupMap<{ id: string }>([a, b, c]);
    const source = [a, b, c];
    t.setList(source);
    const rows = t.mapped();
    source.reverse();
    source.push(d);
    t.setList(source.slice());
    expect(t.items()).toEqual([c, b, a, d]);
    expect(t.mapped()[0]).toBe(rows[2]);
    source.splice(1, 1);
    t.setList([...source]);
    expect(t.items()).toEqual([c, a, d]);
    expect(t.cleaned).toEqual([b]);
    expect(t.created).toEqual([a, b, c, d]);

    // The same array, mutated and re-sent through an always-notifying signal, also works
    // (mapArray keeps its own copy of the previous items).
    const [list, setList] = signal<readonly number[]>([1, 2, 3], { equals: false });
    const same = [1, 2, 3];
    setList(same);
    const created: number[] = [];
    const mapped = mapArray(list, (item) => {
      created.push(item);
      return item * 10;
    });
    expect(mapped()).toEqual([10, 20, 30]);
    same.splice(0, 1);
    same.push(4);
    setList(same);
    expect(mapped()).toEqual([20, 30, 40]);
    expect(created).toEqual([1, 2, 3, 4]);
  });

  test('mapArray: sparse arrays and holes do not crash', () => {
    const t = setupMap<{ id: string } | undefined>([a]);
    t.mapped();
    // biome-ignore lint/suspicious/noSparseArray: the hole is what this test is about.
    const sparse = [a, , b];
    t.setList(sparse);
    expect(t.items()).toEqual([a, undefined, b]);
    const holes = new Array<{ id: string }>(3);
    t.setList(holes);
    expect(t.items()).toEqual([undefined, undefined, undefined]);
    expect(t.cleaned).toEqual([a, b]);
  });

  test('mapArray: rows are created under the owner of the mapArray call (context works)', () => {
    const ctx = createContext('default');
    const [list, setList] = signal<List<string>>(['x']);
    const seen: string[] = [];
    let mapped!: Accessor<string[]>;
    createRoot(() => {
      ctx.Provider({
        value: 'provided',
        get children() {
          mapped = mapArray(list, (item) => {
            seen.push(useContext(ctx));
            return item;
          });
          return null;
        },
      });
    });
    // First read happens outside the provider.
    expect(mapped()).toEqual(['x']);
    setList(['x', 'y']);
    expect(mapped()).toEqual(['x', 'y']);
    expect(seen).toEqual(['provided', 'provided']);
  });

  test('mapArray: rows share the enclosing root for createUniqueId', () => {
    const [list] = signal(['x', 'y']);
    const ids = createRoot(
      () => {
        const mapped = mapArray(list, () => createUniqueId());
        return mapped();
      },
      { prefix: 'p' },
    );
    expect(ids).toEqual(['p0', 'p1']);
  });

  test('mapArray: mapFn runs untracked', () => {
    const [list, setList] = signal<List<string>>(['x']);
    const [other, setOther] = signal(0);
    let calls = 0;
    let listReads = 0;
    const mapped = mapArray(
      () => {
        listReads++;
        return list();
      },
      (item) => {
        calls++;
        return item + other();
      },
    );
    let runs = 0;
    effect(() => {
      mapped();
      runs++;
    });
    setOther(1);
    mapped();
    expect(listReads).toBe(1);
    expect(calls).toBe(1);
    expect(runs).toBe(1);
    setList(['x', 'y']);
    expect(mapped()).toEqual(['x0', 'y1']);
  });

  test('mapArray: disposal order (leaving rows are disposed before new rows are created)', () => {
    const [list, setList] = signal<List<string>>(['a', 'b', 'c']);
    const log: string[] = [];
    const dispose = createRoot((d) => {
      const mapped = mapArray(list, (item) => {
        log.push(`map ${item}`);
        onCleanup(() => log.push(`clean ${item}`));
        return item;
      });
      effect(() => {
        mapped();
      });
      return d;
    });
    expect(log).toEqual(['map a', 'map b', 'map c']);
    log.length = 0;
    setList(['d', 'a', 'e']);
    expect(log).toEqual(['clean b', 'clean c', 'map d', 'map e']);
    log.length = 0;
    dispose();
    expect(log).toEqual(['clean a', 'clean d', 'clean e']);
  });

  test('mapArray: disposing the owner disposes every row once and stops updates', () => {
    const t = setupMap([a, b]);
    t.mapped();
    t.dispose();
    expect(t.cleaned).toEqual([a, b]);
    t.setList([c]);
    t.mapped();
    expect(t.created).toEqual([a, b]);
    expect(t.cleaned).toEqual([a, b]);
  });

  test('mapArray: an error in mapFn reaches the reader, kept rows stay alive, and the next change works', () => {
    const [list, setList] = signal<List<string>>(['a', 'b']);
    const created: string[] = [];
    const cleaned: string[] = [];
    const mapped = createRoot(() =>
      mapArray(list, (item) => {
        created.push(item);
        onCleanup(() => cleaned.push(item));
        if (item === 'bad') throw new Error('bad item');
        return item.toUpperCase();
      }),
    );
    expect(mapped()).toEqual(['A', 'B']);
    setList(['c', 'a', 'bad', 'b']);
    expect(() => mapped()).toThrow('bad item');
    // The failing row, then the row created before it in this update, were disposed; a and b are intact.
    expect(created).toEqual(['a', 'b', 'c', 'bad']);
    expect(cleaned).toEqual(['bad', 'c']);
    // The next read shows the surviving rows, in the order of the failed list.
    expect(mapped()).toEqual(['A', 'B']);
    setList(['b', 'd', 'a']);
    expect(mapped()).toEqual(['B', 'D', 'A']);
    expect(created).toEqual(['a', 'b', 'c', 'bad', 'd']);
    expect(cleaned).toEqual(['bad', 'c']);
  });

  test('mapArray: an error in mapFn goes to catchError around the mapArray call', () => {
    const [list, setList] = signal<List<number>>([1, 2]);
    const errors: unknown[] = [];
    const cleaned: number[] = [];
    let mapped!: Accessor<number[]>;
    createRoot(() => {
      catchError(
        () => {
          mapped = mapArray(list, (item) => {
            onCleanup(() => cleaned.push(item));
            if (item < 0) throw new Error('negative');
            return item;
          });
        },
        (err) => errors.push((err as Error).message),
      );
    });
    expect(mapped()).toEqual([1, 2]);
    setList([-1, 2]);
    // Handled: the same read already shows only the live rows (1 left the list and was disposed).
    expect(mapped()).toEqual([2]);
    expect(errors).toEqual(['negative']);
    expect(cleaned).toEqual([1, -1]);
    setList([2, 3]);
    expect(mapped()).toEqual([2, 3]);
    expect(cleaned).toEqual([1, -1]);
  });

  test('mapArray: a leaving row is cleaned up before its replacement registers (no key, immutable replace)', () => {
    const registry = new Map<number, { id: number; v: number }>();
    const [list, setList] = signal<List<{ id: number; v: number }>>([{ id: 1, v: 1 }]);
    const mapped = createRoot(() =>
      mapArray(list, (item) => {
        registry.set(item.id, item);
        onCleanup(() => registry.delete(item.id));
        return item.v;
      }),
    );
    expect(mapped()).toEqual([1]);
    const next = { id: 1, v: 2 };
    setList([next]);
    expect(mapped()).toEqual([2]);
    expect(registry.get(1)).toBe(next);
  });

  test('mapArray: rows and the fallback hand over in order (the leaving one is cleaned first)', () => {
    let focus: string | null = null;
    const take = (who: string) => {
      focus = who;
      onCleanup(() => {
        if (focus === who) focus = null;
        else focus = `stolen from ${who}`;
      });
    };
    const [list, setList] = signal<List<string>>([]);
    const mapped = createRoot(() =>
      mapArray(
        list,
        (item) => {
          take('row');
          return item;
        },
        {
          fallback: () => {
            take('fallback');
            return 'none';
          },
        },
      ),
    );
    expect(mapped()).toEqual(['none']);
    expect(focus).toBe('fallback');
    setList(['a']);
    expect(mapped()).toEqual(['a']);
    expect(focus).toBe('row');
    setList([]);
    expect(mapped()).toEqual(['none']);
    expect(focus).toBe('fallback');
  });

  test('mapArray: after a failed update the state holds exactly the live rows and the next change works', () => {
    const [list, setList] = signal<List<string>>(['a', 'b', 'c']);
    const log: string[] = [];
    const rows = new Map<string, { item: string; index: Accessor<number> }>();
    const mapped = createRoot(() =>
      mapArray(list, (item, index) => {
        log.push(`map ${item}`);
        onCleanup(() => log.push(`clean ${item}`));
        if (item === 'bad') throw new Error('bad item');
        const row = { item, index };
        rows.set(item, row);
        return row;
      }),
    );
    expect(mapped().map((row) => row.item)).toEqual(['a', 'b', 'c']);
    log.length = 0;
    setList(['c', 'x', 'bad', 'a']);
    expect(() => mapped()).toThrow('bad item');
    // b left and was cleaned first; then x was created, bad failed; bad and x were disposed.
    expect(log).toEqual(['clean b', 'map x', 'map bad', 'clean bad', 'clean x']);
    const survivors = mapped();
    expect(survivors.map((row) => row.item)).toEqual(['c', 'a']);
    expect(survivors[0]).toBe(rows.get('c'));
    expect(survivors[1]).toBe(rows.get('a'));
    expect(survivors.map((row) => row.index())).toEqual([0, 1]);
    expect(mapped()).toBe(survivors);
    log.length = 0;
    setList(['a', 'y']);
    expect(mapped().map((row) => row.item)).toEqual(['a', 'y']);
    expect(mapped().map((row) => row.index())).toEqual([0, 1]);
    expect(log).toEqual(['clean c', 'map y']);
    log.length = 0;
    setList(['b', 'a']);
    expect(mapped().map((row) => row.item)).toEqual(['b', 'a']);
    expect(log).toEqual(['clean y', 'map b']);
  });

  test('mapArray: a failed update that removed every row leaves an empty result, then recovers', () => {
    const [list, setList] = signal<List<string>>(['a']);
    const cleaned: string[] = [];
    const mapped = createRoot(() =>
      mapArray(list, (item) => {
        onCleanup(() => cleaned.push(item));
        if (item === 'bad') throw new Error('bad item');
        return item;
      }),
    );
    expect(mapped()).toEqual(['a']);
    setList(['bad']);
    expect(() => mapped()).toThrow('bad item');
    expect(cleaned).toEqual(['a', 'bad']);
    expect(mapped()).toEqual([]);
    setList(['b', 'a']);
    expect(mapped()).toEqual(['b', 'a']);
  });

  test('mapArray: an unhandled cleanup error of a leaving row reaches the reader after the update completes', () => {
    const [list, setList] = signal<List<string>>(['a', 'b', 'c']);
    const created: string[] = [];
    const mapped = createRoot(() =>
      mapArray(list, (item) => {
        created.push(item);
        onCleanup(() => {
          if (item === 'b') throw new Error('cleanup b');
        });
        return item;
      }),
    );
    expect(mapped()).toEqual(['a', 'b', 'c']);
    setList(['c', 'd', 'a']);
    expect(() => mapped()).toThrow('cleanup b');
    expect(mapped()).toEqual(['c', 'd', 'a']);
    setList(['d']);
    expect(mapped()).toEqual(['d']);
    expect(created).toEqual(['a', 'b', 'c', 'd']);
  });

  test('mapArray: after a failure, the same array mutated and re-sent (equals: false) is reconciled', () => {
    const [list, setList] = signal<readonly string[]>(['a'], { equals: false });
    const mapped = mapArray(list, (item) => {
      if (item === 'bad') throw new Error('bad item');
      return item.toUpperCase();
    });
    expect(mapped()).toEqual(['A']);
    const same = ['a', 'bad'];
    setList(same);
    expect(() => mapped()).toThrow('bad item');
    same[1] = 'b';
    setList(same);
    expect(mapped()).toEqual(['A', 'B']);
  });

  test('mapArray: a throwing key function leaves every row untouched and the next change works', () => {
    const [list, setList] = signal<List<{ id: number }>>([{ id: 1 }, { id: 2 }]);
    const cleaned: number[] = [];
    let created = 0;
    const mapped = createRoot(() =>
      mapArray(
        list,
        (item) => {
          created++;
          onCleanup(() => cleaned.push(item.id));
          return item.id;
        },
        {
          key: (item) => {
            if (item.id < 0) throw new Error('bad key');
            return item.id;
          },
        },
      ),
    );
    const before = mapped();
    expect(before).toEqual([1, 2]);
    setList([{ id: 2 }, { id: -1 }]);
    expect(() => mapped()).toThrow('bad key');
    expect(cleaned).toEqual([]);
    expect(mapped()).toBe(before);
    setList([{ id: 2 }, { id: 3 }]);
    expect(mapped()).toEqual([2, 3]);
    expect(cleaned).toEqual([1]);
    expect(created).toBe(3);
  });

  test('undefined, null and false input give an empty result, and fallback is shown only for those and for []', () => {
    const [list, setList] = signal<List<string>>(undefined);
    const log: string[] = [];
    let fallbackCalls = 0;
    const mapped = createRoot(() =>
      mapArray(list, (item) => item, {
        fallback: () => {
          fallbackCalls++;
          log.push('fallback');
          onCleanup(() => log.push('fallback cleaned'));
          return 'empty';
        },
      }),
    );
    expect(mapped()).toEqual(['empty']);
    setList(null);
    expect(mapped()).toEqual(['empty']);
    setList(false);
    expect(mapped()).toEqual(['empty']);
    setList([]);
    expect(mapped()).toEqual(['empty']);
    expect(fallbackCalls).toBe(1);
    setList(['x']);
    expect(mapped()).toEqual(['x']);
    expect(log).toEqual(['fallback', 'fallback cleaned']);
    setList(['x', 'y']);
    expect(mapped()).toEqual(['x', 'y']);
    setList([]);
    expect(mapped()).toEqual(['empty']);
    expect(fallbackCalls).toBe(2);

    // Without a fallback every empty input gives [].
    const [plain, setPlain] = signal<List<string>>(null);
    const plainMapped = mapArray(plain, (item) => item);
    expect(plainMapped()).toEqual([]);
    setPlain(['x']);
    expect(plainMapped()).toEqual(['x']);
    setPlain(false);
    expect(plainMapped()).toEqual([]);
    setPlain(undefined);
    expect(plainMapped()).toEqual([]);
  });

  test('mapArray: removing every item disposes every row', () => {
    const t = setupMap([a, b, c]);
    t.mapped();
    t.setList(null);
    expect(t.mapped()).toEqual([]);
    expect(t.cleaned).toEqual([a, b, c]);
    t.setList([a]);
    expect(t.items()).toEqual([a]);
    expect(t.created).toEqual([a, b, c, a]);
  });

  test('mapArray: NaN items hit prefix/suffix/swap fast paths with stable array reference and row reuse', () => {
    const t = setupMap<number>([Number.NaN, 1, Number.NaN], { withIndex: true });
    let effectRuns = 0;
    const stop = createRoot((d) => {
      effect(() => {
        t.mapped();
        effectRuns++;
      });
      return d;
    });
    const first = t.mapped();
    expect(effectRuns).toBe(1);
    expect(t.created).toHaveLength(3);

    // Identical list containing NaN returns the exact previous array (no notification).
    t.setList([Number.NaN, 1, Number.NaN]);
    expect(t.mapped()).toBe(first);
    expect(effectRuns).toBe(1);
    expect(t.created).toHaveLength(3);
    expect(t.cleaned).toEqual([]);

    // Middle replacement preserves NaN prefix and suffix rows.
    t.setList([Number.NaN, 2, Number.NaN]);
    const afterMiddle = t.mapped();
    expect(afterMiddle[0]).toBe(first[0]);
    expect(afterMiddle[2]).toBe(first[2]);
    expect(afterMiddle.map((row) => row.index!())).toEqual([0, 1, 2]);
    expect(t.created).toHaveLength(4);
    expect(t.cleaned).toEqual([1]);

    // Swap involving NaN reuses all rows and updates indices.
    t.setList([Number.NaN, 2, 3]);
    const beforeSwap = t.mapped();
    t.setList([3, 2, Number.NaN]);
    const afterSwap = t.mapped();
    expect(afterSwap[0]).toBe(beforeSwap[2]);
    expect(afterSwap[1]).toBe(beforeSwap[1]);
    expect(afterSwap[2]).toBe(beforeSwap[0]);
    expect(afterSwap.map((row) => row.index!())).toEqual([0, 1, 2]);
    expect(t.cleaned).toEqual([1, Number.NaN]);

    stop();
    t.dispose();
  });

  test('mapArray: NaN keys via options.key hit prefix/suffix fast paths and keep array stability', () => {
    const t = setupMap<{ k: unknown; v: number }>(
      [
        { k: Number.NaN, v: 1 },
        { k: 'a', v: 1 },
        { k: Number.NaN, v: 2 },
      ],
      { key: (item) => item.k, withIndex: true },
    );
    const first = t.mapped();
    // New objects with identical NaN keys hit prefix fast path and return the exact previous array.
    t.setList([
      { k: Number.NaN, v: 10 },
      { k: 'a', v: 10 },
      { k: Number.NaN, v: 20 },
    ]);
    expect(t.mapped()).toBe(first);
    expect(t.created).toHaveLength(3);
    expect(t.cleaned).toEqual([]);

    // Middle key replacement preserves NaN-keyed prefix and suffix rows.
    t.setList([
      { k: Number.NaN, v: 30 },
      { k: 'b', v: 30 },
      { k: Number.NaN, v: 40 },
    ]);
    const after = t.mapped();
    expect(after[0]).toBe(first[0]);
    expect(after[2]).toBe(first[2]);
    expect(after[1]!.item).toEqual({ k: 'b', v: 30 });
    expect(after.map((row) => row.index!())).toEqual([0, 1, 2]);
    expect(t.created).toHaveLength(4);
    expect(t.cleaned.map((item) => item.k)).toEqual(['a']);
    t.dispose();
  });

  test('mapArray: owner cleanup after middle reorders/removals disposes rows and fallback cleanly', () => {
    const [list, setList] = signal<List<{ id: number }>>([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
    const cleaned: string[] = [];
    let dispose!: () => void;
    const mapped = createRoot((d) => {
      dispose = d;
      return mapArray(
        list,
        (item, index) => {
          onCleanup(() => cleaned.push(`row:${item.id}`));
          return { id: item.id, index };
        },
        {
          key: (item) => item.id,
          fallback: () => {
            onCleanup(() => cleaned.push('fallback'));
            return { id: -1, index: () => -1 };
          },
        },
      );
    });
    expect(mapped().map((r) => r.id)).toEqual([1, 2, 3, 4]);
    // Exercise middle-section Map/sources/removed/chain buffers.
    setList([{ id: 4 }, { id: 5 }, { id: 2 }, { id: 1 }]);
    expect(mapped().map((r) => r.id)).toEqual([4, 5, 2, 1]);
    expect(cleaned).toEqual(['row:3']);
    // Dispose the enclosing owner: every remaining row cleans up once and further updates stop.
    dispose();
    expect(cleaned).toEqual(['row:3', 'row:1', 'row:2', 'row:4', 'row:5']);
    setList([{ id: 6 }]);
    expect(mapped().map((r) => r.id)).toEqual([4, 5, 2, 1]);
    expect(cleaned).toEqual(['row:3', 'row:1', 'row:2', 'row:4', 'row:5']);

    // Also verify disposing while fallback is active cleans up the fallback once.
    const fbCleaned: string[] = [];
    const [empty, setEmpty] = signal<List<number>>([]);
    const stopFb = createRoot((d) => {
      const m = mapArray(empty, (n) => n, {
        fallback: () => {
          onCleanup(() => fbCleaned.push('fallback'));
          return 0;
        },
      });
      expect(m()).toEqual([0]);
      return d;
    });
    stopFb();
    expect(fbCleaned).toEqual(['fallback']);
    setEmpty([1]);
    expect(fbCleaned).toEqual(['fallback']);
  });

  test('mapArray handles 10,000 items: reorder and append stay under 200 ms', () => {
    const items = Array.from({ length: 10000 }, (_, i) => ({ id: i }));
    const t = setupMap(items, { withIndex: true });
    t.mapped();
    const reversed = items.slice().reverse();
    let start = performance.now();
    t.setList(reversed);
    t.mapped();
    const reorderMs = performance.now() - start;
    const shuffled = items.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = (i * 7919) % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    start = performance.now();
    t.setList(shuffled);
    t.mapped();
    const shuffleMs = performance.now() - start;
    const appended = [...shuffled, ...Array.from({ length: 1000 }, (_, i) => ({ id: 10000 + i }))];
    start = performance.now();
    t.setList(appended);
    t.mapped();
    const appendMs = performance.now() - start;
    expect(t.created).toHaveLength(11000);
    expect(t.cleaned).toHaveLength(0);
    expect(t.items()).toEqual(appended);
    expect(t.mapped().every((row, i) => row.index!() === i)).toBe(true);
    expect(reorderMs).toBeLessThan(200);
    expect(shuffleMs).toBeLessThan(200);
    expect(appendMs).toBeLessThan(200);
  });
});

describe('indexArray', () => {
  function setupIndex<T>(initial: List<T>) {
    const [list, setList] = signal<List<T>>(initial);
    const created: number[] = [];
    const cleaned: number[] = [];
    const mapped = createRoot(() =>
      indexArray<T, { item: Accessor<T>; index: number }>(list, (item, index) => {
        created.push(index);
        onCleanup(() => cleaned.push(index));
        return { item, index };
      }),
    );
    return { setList, mapped, created, cleaned };
  }

  test("indexArray: a changed item updates the slot's accessor and keeps the row", () => {
    const t = setupIndex(['a', 'b']);
    const rows = t.mapped();
    expect(rows.map((row) => row.item())).toEqual(['a', 'b']);
    t.setList(['a', 'z']);
    const after = t.mapped();
    expect(after).toBe(rows);
    expect(after.map((row) => row.item())).toEqual(['a', 'z']);
    expect(t.created).toEqual([0, 1]);
    expect(t.cleaned).toEqual([]);
  });

  test('indexArray: the item accessor updates reactively (only the changed slot re-runs)', () => {
    const [list, setList] = signal<List<string>>(['a', 'b']);
    const log: string[] = [];
    const mapped = createRoot(() =>
      indexArray(list, (item, index) => {
        effect(() => {
          log.push(`${index}:${item()}`);
        });
        return index;
      }),
    );
    effect(() => {
      mapped();
    });
    expect(log).toEqual(['0:a', '1:b']);
    setList(['a', 'c']);
    expect(log).toEqual(['0:a', '1:b', '1:c']);
    // A function item is stored as a value, not treated as an updater.
    const fnList = signal<List<() => string>>([() => 'one']);
    const fnMapped = indexArray(fnList[0], (item) => item);
    const accessor = fnMapped()[0]!;
    const next = () => 'two';
    fnList[1]([next]);
    fnMapped();
    expect(accessor()).toBe(next);
  });

  test('indexArray: list shrinking disposes only trailing rows', () => {
    const t = setupIndex(['a', 'b', 'c', 'd']);
    const rows = t.mapped();
    t.setList(['x', 'y']);
    const after = t.mapped();
    expect(after).toEqual([rows[0], rows[1]]);
    expect(after[0]).toBe(rows[0]);
    expect(after.map((row) => row.item())).toEqual(['x', 'y']);
    expect(t.cleaned).toEqual([2, 3]);
  });

  test('indexArray: growing calls mapFn only for the new slots', () => {
    const t = setupIndex(['a']);
    const rows = t.mapped();
    t.setList(['a', 'b', 'c']);
    const after = t.mapped();
    expect(after[0]).toBe(rows[0]);
    expect(t.created).toEqual([0, 1, 2]);
    expect(after.map((row) => [row.index, row.item()])).toEqual([
      [0, 'a'],
      [1, 'b'],
      [2, 'c'],
    ]);
  });

  test('indexArray: empty inputs, fallback, and clearing', () => {
    const [list, setList] = signal<List<string>>(false);
    const cleaned: string[] = [];
    const mapped = createRoot(() =>
      indexArray(
        list,
        (item) => {
          const first = item();
          onCleanup(() => cleaned.push(first));
          return first;
        },
        {
          fallback: () => {
            onCleanup(() => cleaned.push('fallback'));
            return 'none';
          },
        },
      ),
    );
    expect(mapped()).toEqual(['none']);
    setList(['a', 'b']);
    expect(mapped()).toEqual(['a', 'b']);
    expect(cleaned).toEqual(['fallback']);
    setList(undefined);
    expect(mapped()).toEqual(['none']);
    expect(cleaned).toEqual(['fallback', 'a', 'b']);
  });

  test('indexArray: the fallback is cleaned up before the first row is created, and rows before the fallback', () => {
    const log: string[] = [];
    const [list, setList] = signal<List<string>>([]);
    const mapped = createRoot(() =>
      indexArray(
        list,
        (item, index) => {
          log.push(`map ${index}`);
          onCleanup(() => log.push(`clean ${index}`));
          return item;
        },
        {
          fallback: () => {
            log.push('fallback');
            onCleanup(() => log.push('clean fallback'));
            return () => 'none';
          },
        },
      ),
    );
    mapped();
    setList(['a', 'b']);
    mapped();
    setList([]);
    mapped();
    expect(log).toEqual(['fallback', 'clean fallback', 'map 0', 'map 1', 'clean 0', 'clean 1', 'fallback']);
  });

  test('indexArray: a failed first growth disposes the fallback and leaves an empty result, then recovers', () => {
    const [list, setList] = signal<List<string>>([]);
    const log: string[] = [];
    const mapped = createRoot(() =>
      indexArray(
        list,
        (item) => {
          const value = item();
          if (value === 'bad') throw new Error('bad slot');
          return value;
        },
        {
          fallback: () => {
            onCleanup(() => log.push('clean fallback'));
            return 'none';
          },
        },
      ),
    );
    expect(mapped()).toEqual(['none']);
    setList(['ok', 'bad']);
    expect(() => mapped()).toThrow('bad slot');
    expect(log).toEqual(['clean fallback']);
    expect(mapped()).toEqual([]);
    setList(['ok']);
    expect(mapped()).toEqual(['ok']);
  });

  test('indexArray: an error in mapFn while growing leaves existing slots untouched', () => {
    const [list, setList] = signal<List<string>>(['a']);
    const cleaned: string[] = [];
    const mapped = createRoot(() =>
      indexArray(list, (item) => {
        const value = item();
        onCleanup(() => cleaned.push(value));
        if (value === 'bad') throw new Error('bad slot');
        return item;
      }),
    );
    const [first] = mapped();
    setList(['z', 'ok', 'bad']);
    expect(() => mapped()).toThrow('bad slot');
    expect(cleaned).toEqual(['bad', 'ok']);
    expect(first!()).toBe('a');
    setList(['y', 'ok']);
    const after = mapped();
    expect(after[0]).toBe(first);
    expect(after.map((item) => item())).toEqual(['y', 'ok']);
  });
});

describe('effect readers after a failed update', () => {
  const variants = [
    {
      name: 'mapArray',
      make: (list: Accessor<List<string>>) =>
        mapArray(list, (item) => {
          if (item === 'bad') throw new Error('bad');
          return item;
        }),
    },
    {
      name: 'indexArray',
      make: (list: Accessor<List<string>>) =>
        indexArray(list, (item) => {
          if (item() === 'bad') throw new Error('bad');
          return item;
        }),
    },
  ] as const;
  const show = (rows: readonly unknown[]) =>
    rows.map((row) => (typeof row === 'function' ? (row as Accessor<string>)() : row));

  for (const { name, make } of variants) {
    test(`${name}: an effect reading inside try/catch runs again on the next change after a failure`, () => {
      const [list, setList] = signal<List<string>>(['a']);
      const seen: unknown[] = [];
      createRoot(() => {
        const mapped = make(list);
        effect(() => {
          try {
            seen.push(show(mapped()));
          } catch (err) {
            seen.push(`error ${(err as Error).message}`);
          }
        });
      });
      expect(seen).toEqual([['a']]);
      // The engine brings the memo up to date while checking the effect, before the effect's
      // own try/catch runs, so the unhandled error leaves through the write.
      expect(() => setList(['a', 'bad'])).toThrow('bad');
      expect(seen).toEqual([['a']]);
      setList(['c', 'd']);
      expect(seen).toEqual([['a'], ['c', 'd']]);
      setList(['e']);
      expect(seen).toEqual([['a'], ['c', 'd'], ['e']]);
    });

    test(`${name}: an effect in a catchError root (no try/catch) runs again on the next change after a failure`, () => {
      const [list, setList] = signal<List<string>>(['a']);
      const seen: unknown[] = [];
      const errors: string[] = [];
      createRoot(() => {
        const mapped = make(list);
        catchError(
          () => {
            effect(() => {
              seen.push(show(mapped()));
            });
          },
          (err) => errors.push((err as Error).message),
        );
      });
      expect(seen).toEqual([['a']]);
      setList(['a', 'bad']);
      expect(errors).toEqual(['bad']);
      expect(seen).toEqual([['a']]);
      setList(['c', 'd']);
      expect(seen).toEqual([['a'], ['c', 'd']]);
      setList(['e']);
      expect(seen).toEqual([['a'], ['c', 'd'], ['e']]);
      expect(errors).toEqual(['bad']);
    });
  }
});

describe('$TRACK', () => {
  test('mapArray and indexArray read $TRACK on the list once per run, in tracked context; a plain array gains nothing', () => {
    const plain = [1, 2];
    const reads: boolean[] = [];
    // a probe recording reads of $TRACK (a plain array just misses the symbol on its prototype chain)
    const probe = new Proxy(plain, {
      get(target, key, receiver) {
        if (key === $TRACK) reads.push(isTracking());
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const [list, setList] = signal<number[]>(probe);
    createRoot(() => {
      const mapped = mapArray(list, (x) => x * 10);
      const indexed = indexArray(list, (x) => x);
      effect(() => {
        mapped();
        indexed();
      });
    });
    expect(reads).toEqual([true, true]);
    setList([3]);
    expect(reads).toEqual([true, true]);
    expect(Reflect.ownKeys(plain)).toEqual(['0', '1', 'length']);
    expect((plain as unknown as Record<symbol, unknown>)[$TRACK]).toBeUndefined();
  });
});
