import { afterEach, describe, expect, expectTypeOf, test } from 'vitest';
import { mapArray } from '../../src/reactive/arrays.js';
import { createRoot, onCleanup } from '../../src/reactive/owner.js';
import { effect, memo } from '../../src/reactive/signal.js';
import { produce, reconcile, store, unwrap } from '../../src/store/index.js';

/** Run `fn` in an effect inside a root; returns the root's dispose. */
function watchEffect(fn: () => void): () => void {
  return createRoot((dispose) => {
    effect(fn);
    return dispose;
  });
}

type Item = { id: number; name: string; tags?: string[] };

describe('reconcile', () => {
  test('reconcile: objects with the same key keep their identity and only changed fields notify', () => {
    const [state, setState] = store({
      items: [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' },
        { id: 3, name: 'c' },
      ] as Item[],
    });
    const raws = unwrap(state).items.slice();
    const proxies = state.items.slice();
    const names: string[][] = [[], [], []];
    const memoNames: string[] = [];
    for (let i = 0; i < 3; i++)
      watchEffect(() => {
        names[i]!.push(state.items[i]!.name);
      });
    const second = memo(() => state.items[1]!.name);
    watchEffect(() => {
      memoNames.push(second());
    });
    let lengthRuns = 0;
    watchEffect(() => {
      lengthRuns++;
      state.items.length;
    });

    setState(
      'items',
      reconcile([
        { id: 1, name: 'a' },
        { id: 2, name: 'B' },
        { id: 3, name: 'c' },
      ]),
    );

    expect(unwrap(state).items).toEqual([
      { id: 1, name: 'a' },
      { id: 2, name: 'B' },
      { id: 3, name: 'c' },
    ]);
    for (let i = 0; i < 3; i++) {
      expect(unwrap(state).items[i]).toBe(raws[i]);
      expect(state.items[i]).toBe(proxies[i]);
    }
    expect(names).toEqual([['a'], ['b', 'B'], ['c']]);
    expect(memoNames).toEqual(['b', 'B']);
    expect(lengthRuns).toBe(1);
  });

  test('reconcile: removed items disappear, new items are added, order follows the new data', () => {
    const [state, setState] = store({ items: [1, 2, 3, 4, 5].map((id) => ({ id, name: `n${id}` })) as Item[] });
    const byId = new Map(unwrap(state).items.map((item) => [item.id, item]));
    const orders: number[][] = [];
    watchEffect(() => {
      orders.push(state.items.map((item) => item.id));
    });
    const ids = [5, 6, 2, 4, 7];
    const next = ids.map((id) => ({ id, name: `n${id}` }));
    setState('items', reconcile(next));

    const raw = unwrap(state).items;
    expect(raw).toEqual(next);
    expect(raw.map((item) => item.id)).toEqual(ids);
    for (const item of raw) {
      if (byId.has(item.id)) expect(item).toBe(byId.get(item.id));
      else expect(next).not.toContain(item); // new items are copies of the new data
    }
    expect(orders).toEqual([[1, 2, 3, 4, 5], ids]);

    // shrinking to a prefix, growing again, and emptying
    setState('items', reconcile([{ id: 5, name: 'n5' }]));
    expect(unwrap(state).items).toEqual([{ id: 5, name: 'n5' }]);
    expect(unwrap(state).items[0]).toBe(byId.get(5));
    setState(
      'items',
      reconcile([
        { id: 8, name: 'n8' },
        { id: 5, name: 'n5' },
        { id: 9, name: 'n9' },
      ]),
    );
    expect(unwrap(state).items.map((item) => item.id)).toEqual([8, 5, 9]);
    expect(unwrap(state).items[1]).toBe(byId.get(5));
    setState('items', reconcile<Item[]>([]));
    expect(unwrap(state).items).toEqual([]);
    expect(orders.at(-1)).toEqual([]);
    expect(orders).toHaveLength(5);
  });

  test('reconcile with merge: true merges nested objects instead of replacing', () => {
    type S = {
      user: { id: number; name?: string; role?: string | undefined; prefs: { theme?: string; lang?: string } };
      extra?: number;
    };
    const initial = (): S => ({
      user: { id: 1, name: 'a', role: 'admin', prefs: { theme: 'dark', lang: 'en' } },
      extra: 1,
    });

    // merge: false (default): the state becomes exactly the new data; identities are kept
    const [replaced, setReplaced] = store<S>(initial());
    const prefs = unwrap(replaced).user.prefs;
    setReplaced(reconcile<S>({ user: { id: 1, name: 'b', prefs: { theme: 'light' } } }));
    expect(unwrap(replaced)).toEqual({ user: { id: 1, name: 'b', prefs: { theme: 'light' } } });
    expect(unwrap(replaced).user.prefs).toBe(prefs);

    // merge: true: keys missing from the new data are kept, nested objects are merged in place
    const [merged, setMerged] = store<S>(initial());
    const user = unwrap(merged).user;
    const roles: (string | undefined)[] = [];
    const themes: (string | undefined)[] = [];
    const names: (string | undefined)[] = [];
    watchEffect(() => {
      roles.push(merged.user.role);
    });
    watchEffect(() => {
      themes.push(merged.user.prefs.theme);
    });
    watchEffect(() => {
      names.push(merged.user.name);
    });
    setMerged(reconcile({ user: { id: 1, name: 'b', prefs: { theme: 'light' } } } as S, { merge: true }));
    expect(unwrap(merged)).toEqual({
      user: { id: 1, name: 'b', role: 'admin', prefs: { theme: 'light', lang: 'en' } },
      extra: 1,
    });
    expect(unwrap(merged).user).toBe(user);
    expect(roles).toEqual(['admin']);
    expect(themes).toEqual(['dark', 'light']);
    expect(names).toEqual(['a', 'b']);
    // an explicit undefined still deletes, as in a setState patch
    setMerged(reconcile({ user: { id: 1, role: undefined, prefs: {} } } as S, { merge: true }));
    expect(unwrap(merged)).toEqual({ user: { id: 1, name: 'b', prefs: { theme: 'light', lang: 'en' } }, extra: 1 });
    expect(Object.hasOwn(unwrap(merged).user, 'role')).toBe(false);
    expect(roles).toEqual(['admin', undefined]);
    // a different key is a different entity: it replaces, even with merge: true
    setMerged(reconcile({ user: { id: 2, prefs: {} } } as S, { merge: true }));
    expect(unwrap(merged).user).toEqual({ id: 2, prefs: {} });
    expect(unwrap(merged).user).not.toBe(user);

    // arrays follow the new data in both modes; matched items are merged
    const [list, setList] = store([
      { id: 1, a: 1, b: 1 },
      { id: 2, a: 2, b: 2 },
    ] as { id: number; a?: number; b?: number }[]);
    const second = unwrap(list)[1];
    setList(reconcile<{ id: number; a?: number; b?: number }[]>([{ id: 2, a: 5 }], { merge: true }));
    expect(unwrap(list)).toEqual([{ id: 2, a: 5, b: 2 }]);
    expect(unwrap(list)[0]).toBe(second);
  });

  test('reconcile with a custom key', () => {
    type Row = { uuid: string; id: number; v: number };
    const [state, setState] = store({
      rows: [
        { uuid: 'a', id: 1, v: 1 },
        { uuid: 'b', id: 2, v: 2 },
      ] as Row[],
    });
    const [a, b] = unwrap(state).rows;
    const vs: number[] = [];
    watchEffect(() => {
      vs.push(state.rows[0]!.v);
    });
    // the default key ("id") would match neither; "uuid" matches both, moved
    setState(
      'rows',
      reconcile(
        [
          { uuid: 'b', id: 9, v: 2 },
          { uuid: 'a', id: 8, v: 1 },
        ],
        { key: 'uuid' },
      ),
    );
    expect(unwrap(state).rows).toEqual([
      { uuid: 'b', id: 9, v: 2 },
      { uuid: 'a', id: 8, v: 1 },
    ]);
    expect(unwrap(state).rows[0]).toBe(b);
    expect(unwrap(state).rows[1]).toBe(a);
    expect(vs).toEqual([1, 2]);
    // with the default key the same data replaces both items
    setState(
      'rows',
      reconcile([
        { uuid: 'a', id: 1, v: 1 },
        { uuid: 'b', id: 2, v: 2 },
      ]),
    );
    expect(unwrap(state).rows[0]).not.toBe(a);
    expect(unwrap(state).rows[1]).not.toBe(b);
  });

  test('reconcile of equal data notifies nothing', () => {
    const data = (): { items: Item[]; meta: { total: number; tags: string[] }; flag: boolean } => ({
      items: [
        { id: 1, name: 'a', tags: ['x'] },
        { id: 2, name: 'b' },
      ],
      meta: { total: 2, tags: ['p', 'q'] },
      flag: true,
    });
    const [state, setState] = store(data());
    let runs = 0;
    const deep = memo(() => JSON.stringify(state));
    watchEffect(() => {
      runs++;
      deep();
    });
    watchEffect(() => {
      runs++;
      Object.keys(state);
      state.items.length;
      state.meta.tags.length;
    });
    for (const reader of [() => state.items[0]!.tags![0], () => state.meta.total, () => state.flag]) {
      watchEffect(() => {
        runs++;
        reader();
      });
    }
    expect(runs).toBe(5);
    setState(reconcile(data()));
    setState('items', reconcile(data().items));
    setState(reconcile(Object.freeze(data())));
    expect(runs).toBe(5);
    // a final change still updates
    setState('meta', 'total', 3);
    expect(runs).toBe(7);
  });

  test('reconcile keeps rows alive in a mapArray (the mapFn is not re-called for kept keys)', () => {
    const [state, setState] = store({ items: [1, 2, 3].map((id) => ({ id, name: `n${id}` })) as Item[] });
    const created: number[] = [];
    const disposed: number[] = [];
    const texts: string[] = [];
    let rows!: () => { id: number }[];
    const dispose = createRoot((d) => {
      rows = mapArray(
        () => state.items,
        (item) => {
          created.push(item.id);
          onCleanup(() => disposed.push(item.id));
          // a fine-grained reader inside the row
          effect(() => {
            texts.push(`${item.id}:${item.name}`);
          });
          return { id: item.id };
        },
      );
      return d;
    });
    const before = rows();
    expect(created).toEqual([1, 2, 3]);

    setState(
      'items',
      reconcile([
        { id: 3, name: 'n3' },
        { id: 4, name: 'n4' },
        { id: 1, name: 'renamed' },
      ]),
    );
    const after = rows();
    expect(created).toEqual([1, 2, 3, 4]);
    expect(disposed).toEqual([2]);
    expect(after.map((row) => row.id)).toEqual([3, 4, 1]);
    expect(after[0]).toBe(before[2]);
    expect(after[2]).toBe(before[0]);
    // only the renamed row's reader re-ran, plus the new row's
    expect(texts.slice(0, 3)).toEqual(['1:n1', '2:n2', '3:n3']);
    expect(texts.slice(3).sort()).toEqual(['1:renamed', '4:n4']);

    // the same data again changes nothing
    setState(
      'items',
      reconcile([
        { id: 3, name: 'n3' },
        { id: 4, name: 'n4' },
        { id: 1, name: 'renamed' },
      ]),
    );
    expect(rows()).toBe(after);
    expect(created).toEqual([1, 2, 3, 4]);
    expect(disposed).toEqual([2]);
    expect(texts).toHaveLength(5);
    dispose();
    expect(disposed.slice().sort()).toEqual([1, 2, 3, 4]);
  });

  test('a root array and a root object reconcile in place; the path form works on a missing value', () => {
    const [list, setList] = store([
      { id: 1, v: 1 },
      { id: 2, v: 2 },
    ]);
    const first = unwrap(list)[0];
    const rootRaw = unwrap(list);
    setList(
      reconcile([
        { id: 2, v: 2 },
        { id: 1, v: 5 },
      ]),
    );
    expect(unwrap(list)).toBe(rootRaw);
    expect(unwrap(list)).toEqual([
      { id: 2, v: 2 },
      { id: 1, v: 5 },
    ]);
    expect(unwrap(list)[1]).toBe(first);

    const [obj, setObj] = store<{ a?: number; b?: { c: number }; d?: number[] }>({ a: 1, b: { c: 1 } });
    const b = unwrap(obj).b;
    setObj(reconcile<{ a?: number; b?: { c: number }; d?: number[] }>({ b: { c: 2 }, d: [1] }));
    expect(unwrap(obj)).toEqual({ b: { c: 2 }, d: [1] });
    expect(unwrap(obj).b).toBe(b);

    const [s, setS] = store<{ items?: Item[]; n: number }>({ n: 1 });
    // an optional slot: the state may be undefined, so T includes it
    setS('items', reconcile<Item[] | undefined>([{ id: 1, name: 'a' }]));
    expect(unwrap(s).items).toEqual([{ id: 1, name: 'a' }]);
    setS('n', reconcile(2));
    expect(s.n).toBe(2);
  });

  test('items without the key fall back to matching by position; arrays of primitives and nested arrays work', () => {
    const [state, setState] = store({
      rows: [{ name: 'a' }, { name: 'b' }] as { name: string; id?: number }[],
      nums: [1, 2, 3],
      grid: [
        [1, 2],
        [3, 4],
      ],
    });
    const [r0, r1] = unwrap(state).rows;
    const g0 = unwrap(state).grid[0];
    const names: string[] = [];
    watchEffect(() => {
      names.push(state.rows[1]!.name);
    });
    setState(
      reconcile({
        rows: [{ name: 'a' }, { name: 'B' }, { name: 'c' }],
        nums: [2, 3],
        grid: [
          [1, 9],
          [3, 4],
        ],
      }),
    );
    const raw = unwrap(state);
    expect(raw).toEqual({
      rows: [{ name: 'a' }, { name: 'B' }, { name: 'c' }],
      nums: [2, 3],
      grid: [
        [1, 9],
        [3, 4],
      ],
    });
    expect(raw.rows[0]).toBe(r0);
    expect(raw.rows[1]).toBe(r1);
    expect(raw.grid[0]).toBe(g0);
    expect(names).toEqual(['b', 'B']);
    // a keyed item replaces a keyless one at the same position, and the other way round
    setState('rows', reconcile([{ id: 1, name: 'a' }, { name: 'B' }]));
    expect(unwrap(state).rows[0]).not.toBe(r0);
    expect(unwrap(state).rows[1]).toBe(r1);
    expect(unwrap(state).rows).toEqual([{ id: 1, name: 'a' }, { name: 'B' }]);
  });

  test('duplicate keys each get an item; a moved item with changed fields notifies only those fields', () => {
    const [state, setState] = store({
      items: [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' },
        { id: 3, name: 'c' },
      ] as Item[],
    });
    const [i1, i2, i3] = unwrap(state).items;
    const nameOf2: string[] = [];
    const proxy2 = state.items[1]!;
    watchEffect(() => {
      nameOf2.push(proxy2.name);
    });
    setState(
      'items',
      reconcile([
        { id: 3, name: 'c' },
        { id: 1, name: 'a' },
        { id: 1, name: 'a2' },
        { id: 2, name: 'B' },
      ]),
    );
    const raw = unwrap(state).items;
    expect(raw).toEqual([
      { id: 3, name: 'c' },
      { id: 1, name: 'a' },
      { id: 1, name: 'a2' },
      { id: 2, name: 'B' },
    ]);
    expect(raw[0]).toBe(i3);
    expect(raw[1]).toBe(i1);
    expect(raw[2]).not.toBe(i1);
    expect(raw[3]).toBe(i2);
    expect(nameOf2).toEqual(['b', 'B']);
  });

  test('frozen input is only read; the input is never mutated nor aliased by the store', () => {
    const input = Object.freeze([Object.freeze({ id: 1, name: 'a', tags: Object.freeze(['x']) })]) as unknown as Item[];
    const snapshot = JSON.stringify(input);
    const [state, setState] = store({ items: [] as Item[] });
    setState('items', reconcile(input));
    expect(unwrap(state).items).toEqual(input);
    expect(unwrap(state).items[0]).not.toBe(input[0]);
    expect(Object.isFrozen(unwrap(state).items[0])).toBe(false);
    // the inserted copy is tracked and diffable
    const names: string[] = [];
    watchEffect(() => {
      names.push(state.items[0]!.name);
    });
    setState('items', reconcile<Item[]>([{ id: 1, name: 'b', tags: ['x', 'y'] }]));
    expect(names).toEqual(['a', 'b']);
    expect(JSON.stringify(input)).toBe(snapshot);

    // a mutable input mutated later by the caller does not change the store
    const mutable: Item[] = [{ id: 2, name: 'm', tags: ['t'] }];
    setState('items', reconcile(mutable));
    mutable[0]!.name = 'changed';
    mutable[0]!.tags!.push('u');
    mutable.push({ id: 3, name: 'x' });
    expect(unwrap(state).items).toEqual([{ id: 2, name: 'm', tags: ['t'] }]);
    // and reconciling into the store later does not write into the caller's objects
    setState('items', reconcile<Item[]>([{ id: 2, name: 'z', tags: [] }]));
    expect(mutable).toEqual([
      { id: 2, name: 'changed', tags: ['t', 'u'] },
      { id: 3, name: 'x' },
    ]);
  });

  test('cyclic input is copied with its cycle and does not recurse forever', () => {
    type Node = { id: number; self?: Node; children: Node[]; parent?: Node };
    const make = (): Node => {
      const root: Node = { id: 1, children: [] };
      root.self = root;
      const child: Node = { id: 2, children: [], parent: root };
      root.children.push(child);
      return root;
    };
    const [state, setState] = store<{ tree?: Node }>({});
    setState('tree', reconcile<Node | undefined>(make()));
    const raw = unwrap(state).tree!;
    expect(raw.self).toBe(raw);
    expect(raw.children[0]!.parent).toBe(raw);
    const runs: number[] = [];
    watchEffect(() => {
      runs.push(state.tree!.children[0]!.id);
    });
    // reconciling an equal cyclic graph keeps everything and notifies nothing
    setState('tree', reconcile<Node | undefined>(make()));
    expect(unwrap(state).tree).toBe(raw);
    expect(raw.self).toBe(raw);
    expect(raw.children[0]!.parent).toBe(raw);
    expect(runs).toEqual([2]);
    // the root through setState(reconcile) as well
    const [root, setRoot] = store<Node>(make());
    const rootRaw = unwrap(root);
    setRoot(reconcile(make()));
    expect(unwrap(root)).toBe(rootRaw);
    expect(rootRaw.self).toBe(rootRaw);
    expect(rootRaw.children[0]!.parent).toBe(rootRaw);
  });

  test('input holding store proxies is read through their raw objects, and no proxy enters the raw graph', () => {
    const [other] = store({ list: [{ id: 1, name: 'o' }] as Item[] });
    const [state, setState] = store({ items: [] as Item[] });
    let runs = 0;
    watchEffect(() => {
      runs++;
      other.list[0]!.name;
    });
    setState('items', reconcile(other.list));
    setState('items', reconcile([other.list[0]!]));
    const raw = unwrap(state).items;
    expect(raw).toEqual([{ id: 1, name: 'o' }]);
    expect(unwrap(raw[0])).toBe(raw[0]);
    expect(raw[0]).not.toBe(unwrap(other).list[0]);
    expect(runs).toBe(1);
  });

  test('a store proxy is refused (the store stays read-only); a raw state is updated in one batch', () => {
    const [state] = store({
      items: [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' },
      ] as Item[],
    });
    expect(() => reconcile<Item[]>([])(state.items)).toThrow(/cannot write through a store proxy/);
    expect(unwrap(state).items).toHaveLength(2);
    // called directly on the raw state (as the setter does), the writes are still batched
    const seen: string[] = [];
    watchEffect(() => {
      seen.push(state.items.map((item) => item.name).join());
    });
    const raw = unwrap(state).items;
    expect(
      reconcile<Item[]>([
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ])(raw),
    ).toBe(raw);
    expect(seen).toEqual(['a,b', 'A,B']);
  });

  test('store proxies in the input are read without tracking', () => {
    const [other, setOther] = store({ list: [{ id: 1, name: 'o', tags: ['t'] }] as Item[] });
    let runs = 0;
    watchEffect(() => {
      runs++;
      // reconcile into a plain array that belongs to no store: nothing reactive is written
      reconcile(other.list)([]);
    });
    setOther('list', 0, 'name', 'p');
    setOther('list', 0, 'tags', 0, 'u');
    expect(runs).toBe(1);
  });

  test('keys named like Object.prototype members are ordinary keys', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    const values: unknown[] = [];
    const memoValues: unknown[] = [];
    const keys: string[][] = [];
    const m = memo(() => state.toString);
    watchEffect(() => {
      values.push(state.constructor);
    });
    watchEffect(() => {
      memoValues.push(m());
    });
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    setState(reconcile<Record<string, unknown>>({ a: 1, constructor: 'c', toString: 't' }));
    expect(values).toEqual([Object, 'c']);
    expect(memoValues).toEqual([Object.prototype.toString, 't']);
    expect(keys.at(-1)).toEqual(['a', 'constructor', 'toString']);
    // an inherited name on the new data does not keep a key alive
    setState(reconcile<Record<string, unknown>>({ a: 1 }));
    expect(values).toEqual([Object, 'c', Object]);
    expect(memoValues).toEqual([Object.prototype.toString, 't', Object.prototype.toString]);
    expect(keys.at(-1)).toEqual(['a']);
    expect(keys).toHaveLength(3);
  });
});

describe('reconcile: prototype pollution guards', () => {
  const objectProtoNames = Object.getOwnPropertyNames(Object.prototype);
  const arrayProtoNames = Object.getOwnPropertyNames(Array.prototype);
  afterEach(() => {
    for (const [proto, names] of [
      [Object.prototype, objectProtoNames],
      [Array.prototype, arrayProtoNames],
    ] as const) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (!names.includes(name)) delete (proto as unknown as Record<string, unknown>)[name];
      }
    }
  });
  const unpolluted = (): void => {
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(objectProtoNames);
    expect(Object.getOwnPropertyNames(Array.prototype)).toEqual(arrayProtoNames);
  };

  test('JSON-parsed __proto__ and constructor data stay own keys, at the root, nested and in array items', () => {
    const json =
      '{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":1}},' +
      '"user":{"__proto__":{"isAdmin":true}},"list":[{"id":1,"__proto__":{"polluted":1}}]}';
    const [state, setState] = store<Record<string, unknown>>({ list: [] });
    setState(reconcile(JSON.parse(json) as Record<string, unknown>));
    const raw = unwrap(state);
    expect(Object.getPrototypeOf(raw)).toBe(Object.prototype);
    expect(Object.hasOwn(raw, '__proto__')).toBe(true);
    expect(Object.hasOwn(raw, 'constructor')).toBe(true);
    expect(state.isAdmin).toBeUndefined();
    const user = raw.user as Record<string, unknown>;
    expect(Object.getPrototypeOf(user)).toBe(Object.prototype);
    expect(Object.hasOwn(user, '__proto__')).toBe(true);
    const item = (raw.list as Record<string, unknown>[])[0]!;
    expect(Object.getPrototypeOf(item)).toBe(Object.prototype);
    expect(Object.hasOwn(item, '__proto__')).toBe(true);
    // diffing into the existing own keys (and removing them) also stays on own keys
    setState(reconcile(JSON.parse(json.replace('"isAdmin":true}', '"isAdmin":false}')) as Record<string, unknown>));
    expect((raw.__proto__ as Record<string, unknown>).isAdmin).toBe(false);
    setState(reconcile<Record<string, unknown>>({ list: [] }));
    expect(Object.keys(raw)).toEqual(['list']);
    expect(Object.getPrototypeOf(raw)).toBe(Object.prototype);
    unpolluted();
  });

  test('built-in prototypes in the new data are rejected', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    expect(() => setState(reconcile<Record<string, unknown>>({ a: 1, x: Object.prototype }))).toThrow(
      /built-in prototype cannot be stored/,
    );
    expect(() => setState(reconcile<Record<string, unknown>>({ a: 1, y: [Array.prototype] }))).toThrow(
      /built-in prototype cannot be stored/,
    );
    expect(Object.getPrototypeOf(unwrap(state))).toBe(Object.prototype);
    unpolluted();
  });
});

describe('reconcile: randomised model check', () => {
  /** Mulberry32: a small seeded PRNG. */
  function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  type Row = { id: number; v: number; nested: { w: number } };

  test('random removals, additions, moves and edits: content, identities and effect runs match the model', () => {
    for (const seed of [1, 2, 3]) {
      const random = rng(seed);
      const int = (n: number): number => Math.floor(random() * n);
      let nextId = 0;
      const fresh = (): Row => ({ id: nextId++, v: int(3), nested: { w: int(3) } });
      let model: Row[] = Array.from({ length: 6 }, fresh);
      const [state, setState] = store({ items: structuredClone(model) });
      const disposers: (() => void)[] = [];
      // readers on fields of items found by key; each records what it saw
      type Reader = { id: number; field: 'v' | 'w'; runs: number; seen: (number | undefined)[] };
      const readers: Reader[] = [];
      const addReader = (id: number, field: 'v' | 'w'): void => {
        const reader: Reader = { id, field, runs: 0, seen: [] };
        readers.push(reader);
        const proxy = state.items.find((item) => item.id === id)!;
        const memoW = memo(() => proxy.nested.w);
        disposers.push(
          watchEffect(() => {
            reader.runs++;
            reader.seen.push(field === 'v' ? proxy.v : memoW());
          }),
        );
      };
      let lengthRuns = 0;
      disposers.push(
        watchEffect(() => {
          lengthRuns++;
          state.items.length;
        }),
      );

      for (let step = 0; step < 150; step++) {
        const next: Row[] = structuredClone(model);
        for (let n = int(4); n > 0; n--) {
          const op = int(5);
          if (op === 0 && next.length > 0) next.splice(int(next.length), 1);
          else if (op === 1) next.splice(int(next.length + 1), 0, fresh());
          else if (op === 2 && next.length > 1) next.splice(int(next.length), 0, next.splice(int(next.length), 1)[0]!);
          else if (op === 3 && next.length > 0) next[int(next.length)]!.v = int(3);
          else if (op === 4 && next.length > 0) next[int(next.length)]!.nested.w = int(3);
        }
        if (step % 10 === 0) next.reverse();

        const rawBefore = new Map(unwrap(state).items.map((item) => [item.id, item] as const));
        const nestedBefore = new Map(unwrap(state).items.map((item) => [item.id, item.nested] as const));
        const expectedRuns = readers.map((reader) => {
          const prev = model.find((item) => item.id === reader.id);
          const now = next.find((item) => item.id === reader.id);
          // a reader of a removed item keeps its (detached) proxy: it does not re-run
          if (prev === undefined || now === undefined) return reader.runs;
          const changed = reader.field === 'v' ? prev.v !== now.v : prev.nested.w !== now.nested.w;
          return reader.runs + (changed ? 1 : 0);
        });
        const lengthBefore = lengthRuns;
        const input = structuredClone(next);
        const inputCopy = structuredClone(next);

        setState('items', reconcile(input));

        expect(unwrap(state).items).toEqual(next);
        expect(input).toEqual(inputCopy);
        for (const item of unwrap(state).items) {
          const before = rawBefore.get(item.id);
          if (before !== undefined) {
            expect(item).toBe(before);
            expect(item.nested).toBe(nestedBefore.get(item.id));
          } else {
            expect(input).not.toContain(item);
          }
        }
        readers.forEach((reader, i) => {
          expect(reader.runs).toBe(expectedRuns[i]);
          const now = next.find((item) => item.id === reader.id);
          if (now !== undefined) expect(reader.seen.at(-1)).toBe(reader.field === 'v' ? now.v : now.nested.w);
        });
        expect(lengthRuns).toBe(lengthBefore + (model.length !== next.length ? 1 : 0));

        model = next;
        if (model.length > 0 && readers.length < 40) addReader(model[int(model.length)]!.id, int(2) === 0 ? 'v' : 'w');
      }
      expect(readers.length).toBeGreaterThan(20);

      // a final effect still updates
      const finals: number[] = [];
      setState('items', reconcile([{ id: -1, v: 1, nested: { w: 1 } }]));
      disposers.push(
        watchEffect(() => {
          finals.push(state.items[0]!.v);
        }),
      );
      setState('items', reconcile([{ id: -1, v: 2, nested: { w: 1 } }]));
      expect(finals).toEqual([1, 2]);
      for (const dispose of disposers) dispose();
    }
  });
});

describe('reconcile and produce types', () => {
  interface Todo {
    id: number;
    title: string;
    done: boolean;
    note?: string;
  }
  interface State {
    todos: Todo[];
    user: { name: string; tags: string[] };
    count: number;
  }
  const initial = (): State => ({
    todos: [{ id: 1, title: 'a', done: false }],
    user: { name: 'n', tags: [] },
    count: 0,
  });

  test('inline literal data typechecks at a path and at the root, and is applied', () => {
    const [state, setState] = store<State>(initial());
    setState(
      'todos',
      reconcile([
        { id: 1, title: 'x', done: false },
        { id: 2, title: 'y', done: true },
      ]),
    );
    setState('user', reconcile({ name: 'm', tags: ['t'] }));
    setState('todos', 0, reconcile({ id: 1, title: 'z', done: true, note: 'n' }));
    setState(reconcile({ todos: [], user: { name: 'r', tags: [] }, count: 3 }));
    setState(
      reconcile(
        { todos: [{ id: 5, title: 'q', done: false }], user: { name: 'r', tags: ['a'] }, count: 4 },
        { merge: true },
      ),
    );
    expect(unwrap(state)).toEqual({
      todos: [{ id: 5, title: 'q', done: false }],
      user: { name: 'r', tags: ['a'] },
      count: 4,
    });
    const typeOnly = (): void => {
      // @ts-expect-error a field of the wrong type
      setState('todos', reconcile([{ id: 1, title: 2, done: false }]));
      // @ts-expect-error a missing required field
      setState('todos', reconcile([{ id: 1, done: false }]));
      // @ts-expect-error the wrong kind at the root
      setState(reconcile({ count: 'x' }));
    };
    void typeOnly;
    expectTypeOf(reconcile([{ id: 1 }])).returns.toEqualTypeOf<{ id: number }[]>();
  });

  test('produce typechecks at a path and at the root, and is applied', () => {
    const [state, setState] = store<State>(initial());
    setState(
      'todos',
      produce((todos) => {
        expectTypeOf(todos).toEqualTypeOf<Todo[]>();
        todos.push({ id: 2, title: 'b', done: true });
      }),
    );
    setState(
      'user',
      produce((user) => {
        expectTypeOf(user).toEqualTypeOf<{ name: string; tags: string[] }>();
        user.tags.push('x');
      }),
    );
    setState(
      produce((draft) => {
        expectTypeOf(draft).toEqualTypeOf<State>();
        draft.count++;
      }),
    );
    expect(unwrap(state).todos.map((todo) => todo.id)).toEqual([1, 2]);
    expect(unwrap(state).user.tags).toEqual(['x']);
    expect(unwrap(state).count).toBe(1);
  });
});

test("symbol keys are not reconciled: the data's are not copied, the state's are kept", () => {
  const tag = Symbol('tag');
  const [state, setState] = store<Record<PropertyKey, unknown>>({ a: 1, [tag]: 'kept' });
  setState(reconcile<Record<PropertyKey, unknown>>({ b: 2, [Symbol.for('new')]: 'dropped' }));
  expect(Reflect.ownKeys(unwrap(state))).toEqual(['b', tag]);
  expect(unwrap(state)[tag]).toBe('kept');
});
