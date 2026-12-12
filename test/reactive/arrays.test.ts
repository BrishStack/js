import { describe, expect, test } from 'vitest';
import { indexArray, mapArray } from '../../src/reactive/arrays.js';
import { catchError, createContext, createRoot, onCleanup, useContext } from '../../src/reactive/owner.js';
import { effect, signal } from '../../src/reactive/signal.js';
import { createUniqueId } from '../../src/reactive/utils.js';
import type { Accessor } from '../../src/reactive/types.js';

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
    const mapFn = options?.withIndex === true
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
    effect(() => { seen.push(rc!.index!()); });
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
    const mapped = mapArray(list, (...args: unknown[]) => { lengths.push(args.length); return 0; });
    mapped();
    const mapped2 = mapArray(list, (_item: unknown, i: Accessor<number>) => { lengths.push(typeof i === 'function' ? 2 : 0); return 0; });
    mapped2();
    expect(lengths).toEqual([1, 2]);
  });

  test('mapArray with key reuses a row when the item is a new object with the same key', () => {
    const t = setupMap<{ id: string; v: number }>(
      [{ id: 'a', v: 1 }, { id: 'b', v: 1 }],
      { key: (item) => item.id },
    );
    const [ra, rb] = t.mapped();
    t.setList([{ id: 'b', v: 2 }, { id: 'a', v: 2 }, { id: 'c', v: 2 }]);
    const after = t.mapped();
    expect(after[0]).toBe(rb);
    expect(after[1]).toBe(ra);
    // The reused row keeps the item it was created with: keyed rows are not updated with the new object.
    expect(after.map((row) => [row.item.id, row.item.v])).toEqual([['b', 1], ['a', 1], ['c', 2]]);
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
    const mapped = mapArray(list, (item) => { created.push(item); return item * 10; });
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
    const ids = createRoot(() => {
      const mapped = mapArray(list, () => createUniqueId());
      return mapped();
    }, { prefix: 'p' });
    expect(ids).toEqual(['p0', 'p1']);
  });

  test('mapArray: mapFn runs untracked', () => {
    const [list, setList] = signal<List<string>>(['x']);
    const [other, setOther] = signal(0);
    let calls = 0;
    let listReads = 0;
    const mapped = mapArray(() => { listReads++; return list(); }, (item) => { calls++; return item + other(); });
    let runs = 0;
    effect(() => { mapped(); runs++; });
    setOther(1);
    mapped();
    expect(listReads).toBe(1);
    expect(calls).toBe(1);
    expect(runs).toBe(1);
    setList(['x', 'y']);
    expect(mapped()).toEqual(['x0', 'y1']);
  });

  test('mapArray: disposal order (new rows are created before leaving rows are disposed)', () => {
    const [list, setList] = signal<List<string>>(['a', 'b', 'c']);
    const log: string[] = [];
    const dispose = createRoot((d) => {
      const mapped = mapArray(list, (item) => {
        log.push(`map ${item}`);
        onCleanup(() => log.push(`clean ${item}`));
        return item;
      });
      effect(() => { mapped(); });
      return d;
    });
    expect(log).toEqual(['map a', 'map b', 'map c']);
    log.length = 0;
    setList(['d', 'a', 'e']);
    expect(log).toEqual(['map d', 'map e', 'clean b', 'clean c']);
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
    setList(['b', 'd', 'a']);
    expect(mapped()).toEqual(['B', 'D', 'A']);
    expect(created).toEqual(['a', 'b', 'c', 'bad', 'd']);
    expect(cleaned).toEqual(['bad', 'c']);
  });

  test('mapArray: an error in mapFn goes to catchError around the mapArray call', () => {
    const [list, setList] = signal<List<number>>([1]);
    const errors: unknown[] = [];
    let mapped!: Accessor<number[]>;
    createRoot(() => {
      catchError(() => {
        mapped = mapArray(list, (item) => {
          if (item < 0) throw new Error('negative');
          return item;
        });
      }, (err) => errors.push((err as Error).message));
    });
    expect(mapped()).toEqual([1]);
    setList([1, -1]);
    expect(mapped()).toEqual([1]);
    expect(errors).toEqual(['negative']);
    setList([2, 1]);
    expect(mapped()).toEqual([2, 1]);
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
        effect(() => { log.push(`${index}:${item()}`); });
        return index;
      }),
    );
    effect(() => { mapped(); });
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
    expect(after.map((row) => [row.index, row.item()])).toEqual([[0, 'a'], [1, 'b'], [2, 'c']]);
  });

  test('indexArray: empty inputs, fallback, and clearing', () => {
    const [list, setList] = signal<List<string>>(false);
    const cleaned: string[] = [];
    const mapped = createRoot(() =>
      indexArray(list, (item) => {
        const first = item();
        onCleanup(() => cleaned.push(first));
        return first;
      }, { fallback: () => { onCleanup(() => cleaned.push('fallback')); return 'none'; } }),
    );
    expect(mapped()).toEqual(['none']);
    setList(['a', 'b']);
    expect(mapped()).toEqual(['a', 'b']);
    expect(cleaned).toEqual(['fallback']);
    setList(undefined);
    expect(mapped()).toEqual(['none']);
    expect(cleaned).toEqual(['fallback', 'a', 'b']);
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
