import { describe, expect, test } from 'vitest';
import { indexArray, mapArray } from '../../src/reactive/arrays.js';
import { createRoot, onCleanup } from '../../src/reactive/owner.js';
import { effect, memo } from '../../src/reactive/signal.js';
import { $TRACK } from '../../src/reactive/track.js';
import { trackedNodeCount } from '../../src/store/proxy.js';
import { produce, reconcile, store, unwrap } from '../../src/store/index.js';
import type { Accessor } from '../../src/reactive/types.js';

/** Run `fn` in an effect inside a root; returns the root's dispose. */
function watchEffect(fn: () => void): () => void {
  return createRoot((dispose) => {
    effect(fn);
    return dispose;
  });
}

type Item = { id: number; name: string };
const items = (...ids: number[]): Item[] => ids.map((id) => ({ id, name: `n${id}` }));

/** `mapArray(() => state.items, ...)` under an effect (as `For` renders it), logging mapFn calls and cleanups. */
function setupMapped(initial: Item[]) {
  const [state, setState] = store({ items: initial, other: 0 });
  const created: number[] = [];
  const disposed: number[] = [];
  const views: number[][] = [];
  let listRuns = 0;
  let rows!: Accessor<{ id: number }[]>;
  const dispose = createRoot((d) => {
    rows = mapArray(
      () => {
        listRuns++;
        return state.items;
      },
      (item) => {
        created.push(item.id);
        onCleanup(() => disposed.push(item.id));
        return { id: item.id };
      },
    );
    effect(() => {
      views.push(rows().map((row) => row.id));
    });
    return d;
  });
  return { state, setState, created, disposed, views, rows, dispose, listRuns: () => listRuns };
}

describe('mapArray and indexArray over a store array (in-place changes)', () => {
  test('mapArray(() => state.items) updates after index writes, produce push, length truncation, splice and reverse', () => {
    const t = setupMapped(items(1, 2, 3));
    expect(t.views).toEqual([[1, 2, 3]]);

    t.setState('items', 1, { id: 9, name: 'n9' });
    expect(t.views.at(-1)).toEqual([1, 9, 3]);
    expect(t.disposed).toEqual([2]);

    t.setState(
      'items',
      produce((list) => {
        list.push({ id: 4, name: 'n4' }, { id: 5, name: 'n5' });
      }),
    );
    expect(t.views.at(-1)).toEqual([1, 9, 3, 4, 5]);

    t.setState('items', 'length', 3);
    expect(t.views.at(-1)).toEqual([1, 9, 3]);
    expect(t.disposed).toEqual([2, 4, 5]);

    t.setState(
      'items',
      produce((list) => {
        list.splice(0, 1, { id: 6, name: 'n6' }, { id: 7, name: 'n7' });
      }),
    );
    expect(t.views.at(-1)).toEqual([6, 7, 9, 3]);

    const before = t.rows();
    t.setState(
      'items',
      produce((list) => {
        list.reverse();
      }),
    );
    expect(t.views.at(-1)).toEqual([3, 9, 7, 6]);
    // reordering reuses the rows: items are the same store proxies
    expect(t.rows().slice().reverse()).toEqual(before);
    expect(t.created).toEqual([1, 2, 3, 9, 4, 5, 6, 7]);
    // each setState re-ran the list once (batched)
    expect(t.views).toHaveLength(6);
    t.dispose();
  });

  test('reconcile adds and removes rows in one update; an equal write or reconcile does not re-run the list', () => {
    const t = setupMapped(items(1, 2, 3));
    const runs = t.listRuns();
    t.setState('items', reconcile(items(3, 4, 1)));
    expect(t.views).toEqual([
      [1, 2, 3],
      [3, 4, 1],
    ]);
    expect(t.created).toEqual([1, 2, 3, 4]);
    expect(t.disposed).toEqual([2]);
    expect(t.listRuns()).toBe(runs + 1);

    t.setState('items', reconcile(items(3, 4, 1)));
    t.setState('items', 0, unwrap(t.state).items[0]!);
    t.setState('items', 'length', 3);
    expect(t.listRuns()).toBe(runs + 1);
    expect(t.views).toHaveLength(2);
    t.dispose();
  });

  test('item field changes and unrelated writes do not re-run the list, nor an effect reading state.items', () => {
    const t = setupMapped(items(1, 2));
    let itemsReads = 0;
    watchEffect(() => {
      itemsReads++;
      t.state.items;
    });
    const runs = t.listRuns();
    t.setState('items', 0, 'name', 'renamed');
    t.setState('other', 1);
    expect(t.listRuns()).toBe(runs);
    expect(itemsReads).toBe(1);
    expect(t.views).toHaveLength(1);
    // an in-place array change does not re-run a reader of the property either
    t.setState(
      'items',
      produce((list) => {
        list.push({ id: 3, name: 'n3' });
      }),
    );
    expect(itemsReads).toBe(1);
    expect(t.views.at(-1)).toEqual([1, 2, 3]);
    t.dispose();
  });

  test('indexArray(() => state.items) updates slots in place and grows and shrinks', () => {
    const [state, setState] = store({ items: [1, 2, 3] });
    const created: number[] = [];
    const views: number[][] = [];
    const dispose = createRoot((d) => {
      const rows = indexArray(
        () => state.items,
        (item, index) => {
          created.push(index);
          return item;
        },
      );
      effect(() => {
        views.push(rows().map((item) => item()));
      });
      return d;
    });
    setState('items', 1, 20);
    expect(views.at(-1)).toEqual([1, 20, 3]);
    setState(
      'items',
      produce((list) => {
        list.push(4);
      }),
    );
    expect(views.at(-1)).toEqual([1, 20, 3, 4]);
    setState('items', 'length', 2);
    expect(views.at(-1)).toEqual([1, 20]);
    expect(created).toEqual([0, 1, 2, 3]);
    dispose();
  });

  test('one tracking node per store array, not one per index; the symbol is not a key of the data', () => {
    const t = setupMapped(items(1, 2, 3));
    const raw = unwrap(t.state).items;
    expect(trackedNodeCount(raw)).toBe(1);
    expect(Reflect.ownKeys(t.state.items)).toEqual(['0', '1', '2', 'length']);
    expect(Reflect.ownKeys(raw)).toEqual(['0', '1', '2', 'length']);
    expect(JSON.stringify(t.state.items)).toBe(JSON.stringify(items(1, 2, 3)));
    expect((t.state.items as unknown as Record<symbol, unknown>)[$TRACK]).toBeUndefined();
    expect($TRACK in t.state.items).toBe(false);
    t.dispose();
  });

  test('a memo reading state.items[$TRACK] re-runs once per batched change', () => {
    const [state, setState] = store({ items: [1, 2] });
    let runs = 0;
    const m = memo(() => {
      runs++;
      (state.items as unknown as Record<symbol, unknown>)[$TRACK];
      return runs;
    });
    watchEffect(() => {
      m();
    });
    setState(
      'items',
      produce((list) => {
        list.push(3);
        list[0] = 0;
        list.splice(1, 1);
      }),
    );
    expect(runs).toBe(2);
    setState('items', 0, 0);
    expect(runs).toBe(2);
  });
});
