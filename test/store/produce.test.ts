import { afterEach, describe, expect, test } from 'vitest';
import { createRoot } from '../../src/reactive/owner.js';
import { effect, memo } from '../../src/reactive/signal.js';
import { produce, store, unwrap } from '../../src/store/index.js';

/** Run `fn` in an effect inside a root; returns the root's dispose. */
function watchEffect(fn: () => void): () => void {
  return createRoot((dispose) => {
    effect(fn);
    return dispose;
  });
}

/** True when no store or draft proxy is reachable from `value` (`unwrap` returns raws for proxies). */
function hasNoProxies(value: unknown, seen = new Set<object>()): boolean {
  if (typeof value !== 'object' || value === null || seen.has(value)) return true;
  seen.add(value);
  if (unwrap(value) !== value) return false;
  return Object.values(value).every((v) => hasNoProxies(v, seen));
}

describe('produce', () => {
  test('produce: draft mutations update the store and notify once per affected property', () => {
    const [state, setState] = store({ a: 1, b: 1, c: 1, user: { name: 'x', age: 1 } });
    const runs = { a: 0, b: 0, c: 0, name: 0, age: 0, all: 0 };
    const seen: string[] = [];
    watchEffect(() => {
      runs.a++;
      state.a;
    });
    watchEffect(() => {
      runs.b++;
      state.b;
    });
    watchEffect(() => {
      runs.c++;
      state.c;
    });
    watchEffect(() => {
      runs.name++;
      state.user.name;
    });
    watchEffect(() => {
      runs.age++;
      state.user.age;
    });
    const sum = memo(() => state.a + state.b + state.user.age);
    watchEffect(() => {
      runs.all++;
      seen.push(`${sum()}`);
    });

    setState(
      produce((draft) => {
        draft.a = 2;
        draft.a = 3; // a second write to the same property still notifies once
        draft.b = 5;
        draft.user.age = 10;
        // reads see the writes made so far in this draft
        expect(draft.a).toBe(3);
        expect(draft.user.age).toBe(10);
      }),
    );

    expect(unwrap(state)).toEqual({ a: 3, b: 5, c: 1, user: { name: 'x', age: 10 } });
    expect(runs).toEqual({ a: 2, b: 2, c: 1, name: 1, age: 2, all: 2 });
    expect(seen).toEqual(['3', '18']);
  });

  test('produce works on nested arrays (push, splice, index assignment)', () => {
    const [state, setState] = store({ list: [1, 2, 3] as number[] });
    const lengths: number[] = [];
    const firsts: number[] = [];
    const mapped: number[][] = [];
    watchEffect(() => {
      lengths.push(state.list.length);
    });
    watchEffect(() => {
      firsts.push(state.list[0]!);
    });
    watchEffect(() => {
      mapped.push(state.list.map((x) => x));
    });

    setState(
      produce((draft) => {
        draft.list.push(4);
      }),
    );
    expect(unwrap(state).list).toEqual([1, 2, 3, 4]);
    expect(lengths).toEqual([3, 4]);
    expect(firsts).toEqual([1]);
    expect(mapped).toEqual([
      [1, 2, 3],
      [1, 2, 3, 4],
    ]);

    setState(
      produce((draft) => {
        draft.list.splice(1, 2, 9);
      }),
    );
    expect(unwrap(state).list).toEqual([1, 9, 4]);
    expect(lengths).toEqual([3, 4, 3]);
    expect(firsts).toEqual([1]);
    expect(mapped.at(-1)).toEqual([1, 9, 4]);
    expect(mapped).toHaveLength(3);

    setState(
      produce((draft) => {
        draft.list[0] = 7;
      }),
    );
    expect(firsts).toEqual([1, 7]);
    expect(lengths).toEqual([3, 4, 3]);
    expect(mapped.at(-1)).toEqual([7, 9, 4]);

    // several array methods in one produce: one run per reader
    setState(
      produce((draft) => {
        draft.list.unshift(0);
        draft.list.reverse();
        draft.list.sort((x, y) => x - y);
        draft.list.shift();
        draft.list.pop();
        draft.list.push(5, 6);
      }),
    );
    expect(unwrap(state).list).toEqual([4, 7, 5, 6]);
    expect(mapped).toHaveLength(5);
    expect(mapped.at(-1)).toEqual([4, 7, 5, 6]);
    expect(firsts).toEqual([1, 7, 4]);
    expect(lengths).toEqual([3, 4, 3, 4]);

    setState(
      produce((draft) => {
        draft.list.length = 1;
      }),
    );
    expect(unwrap(state).list).toEqual([4]);
    expect(lengths.at(-1)).toBe(1);
    expect(mapped.at(-1)).toEqual([4]);
  });

  test('works on a root array and through a path; the store keeps its identities', () => {
    const [list, setList] = store([
      { id: 1, done: false },
      { id: 2, done: false },
    ]);
    const first = list[0];
    const done: boolean[] = [];
    watchEffect(() => {
      done.push(list[1]!.done);
    });
    setList(
      produce((draft) => {
        draft[1]!.done = true;
        draft.push({ id: 3, done: false });
      }),
    );
    expect(unwrap(list)).toEqual([
      { id: 1, done: false },
      { id: 2, done: true },
      { id: 3, done: false },
    ]);
    expect(list[0]).toBe(first);
    expect(done).toEqual([false, true]);

    const [state, setState] = store({ todo: { title: 'a', tags: ['x'] } });
    const titles: string[] = [];
    watchEffect(() => {
      titles.push(state.todo.title);
    });
    setState(
      'todo',
      produce((draft) => {
        draft.title = 'b';
        draft.tags.push('y');
      }),
    );
    expect(unwrap(state)).toEqual({ todo: { title: 'b', tags: ['x', 'y'] } });
    expect(titles).toEqual(['a', 'b']);
  });

  test('delete and assigning undefined delete the key; key readers update', () => {
    const [state, setState] = store<{ a?: number; b?: number | undefined; c: number }>({ a: 1, b: 2, c: 3 });
    const keys: string[][] = [];
    const as: (number | undefined)[] = [];
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    watchEffect(() => {
      as.push(state.a);
    });
    setState(
      produce((draft) => {
        delete draft.a;
        draft.b = undefined;
      }),
    );
    expect(Object.keys(unwrap(state))).toEqual(['c']);
    expect(Object.hasOwn(unwrap(state), 'b')).toBe(false);
    expect(keys).toEqual([['a', 'b', 'c'], ['c']]);
    expect(as).toEqual([1, undefined]);
  });

  test('values assigned into the draft are unwrapped: no draft or store proxy enters the raw graph', () => {
    const [other] = store({ inner: { v: 1 } });
    const [state, setState] = store<{ a: { n: number }; b?: unknown; c?: unknown; d?: unknown; list: unknown[] }>({
      a: { n: 1 },
      list: [],
    });
    setState(
      produce((draft) => {
        draft.b = draft.a; // a draft
        draft.c = { nested: draft.a, other: other.inner }; // a plain object holding a draft and a store proxy
        draft.d = other.inner; // a store proxy
        draft.list.push(draft.a, [draft.a]);
      }),
    );
    const raw = unwrap(state);
    expect(raw.b).toBe(raw.a);
    expect((raw.c as { nested: unknown }).nested).toBe(raw.a);
    expect(raw.d).toBe(unwrap(other).inner);
    expect(raw.list[0]).toBe(raw.a);
    expect(hasNoProxies(raw)).toBe(true);
    // the store still tracks the shared object through both paths
    const ns: number[] = [];
    watchEffect(() => {
      ns.push((state.b as { n: number }).n);
    });
    setState('a', 'n', 2);
    expect(ns).toEqual([1, 2]);
  });

  test('the draft is revoked after produce returns: a retained draft throws instead of writing', () => {
    const [state, setState] = store({ a: 1, nested: { b: 1 } });
    let kept: { a: number; nested: { b: number } } | undefined;
    let keptNested: { b: number } | undefined;
    setState(
      produce((draft) => {
        kept = draft;
        keptNested = draft.nested;
        expect(draft.nested).toBe(keptNested); // one draft per object within a produce
      }),
    );
    expect(() => {
      kept!.a = 2;
    }).toThrow(TypeError);
    expect(() => {
      keptNested!.b = 2;
    }).toThrow(TypeError);
    expect(() => kept!.a).toThrow(TypeError);
    expect(() => setState('nested', keptNested!)).toThrow(TypeError);
    expect(unwrap(state)).toEqual({ a: 1, nested: { b: 1 } });
  });

  test('if the callback throws, the writes made so far stay applied and readers are notified once', () => {
    const [state, setState] = store({ a: 1, b: 1 });
    const seen: string[] = [];
    watchEffect(() => {
      seen.push(`${state.a},${state.b}`);
    });
    const boom = new Error('boom');
    expect(() =>
      setState(
        produce((draft) => {
          draft.a = 2;
          draft.b = 2;
          throw boom;
        }),
      ),
    ).toThrow(boom);
    expect(unwrap(state)).toEqual({ a: 2, b: 2 });
    expect(seen).toEqual(['1,1', '2,2']);
    // the store still works afterwards
    setState('a', 3);
    expect(seen).toEqual(['1,1', '2,2', '3,2']);
  });

  test('a store proxy is refused (the store stays read-only); a raw state is updated in one batch', () => {
    const [state] = store({ a: 1, b: 1 });
    expect(() =>
      produce<{ a: number; b: number }>((draft) => {
        draft.a = 2;
      })(state),
    ).toThrow(/cannot write through a store proxy/);
    expect(unwrap(state)).toEqual({ a: 1, b: 1 });
    // called directly on the raw state (as the setter does), the writes are still batched
    const seen: string[] = [];
    watchEffect(() => {
      seen.push(`${state.a},${state.b}`);
    });
    const raw = unwrap(state);
    expect(
      produce<{ a: number; b: number }>((draft) => {
        draft.a = 2;
        draft.b = 2;
      })(raw),
    ).toBe(raw);
    expect(seen).toEqual(['1,1', '2,2']);
  });

  test('keys named like Object.prototype members are ordinary keys in a draft', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: 1 });
    const values: unknown[] = [];
    const memoValues: unknown[] = [];
    const m = memo(() => state.toString);
    watchEffect(() => {
      values.push(state.constructor);
    });
    watchEffect(() => {
      memoValues.push(m());
    });
    // string-typed keys: on a Record, `draft.constructor` is typed as Object's member
    const ctor: string = 'constructor';
    const toStr: string = 'toString';
    setState(
      produce((draft) => {
        draft[ctor] = 'c';
        draft[toStr] = 't';
      }),
    );
    expect(values).toEqual([Object, 'c']);
    expect(memoValues).toEqual([Object.prototype.toString, 't']);
    setState(
      produce((draft) => {
        delete draft[ctor];
        draft[toStr] = undefined;
      }),
    );
    expect(values).toEqual([Object, 'c', Object]);
    expect(memoValues).toEqual([Object.prototype.toString, 't', Object.prototype.toString]);
    expect(Object.keys(unwrap(state))).toEqual(['a']);
  });

  test('a frozen nested value is returned as is (not drafted) and cannot be written', () => {
    const frozen = Object.freeze({ v: 1 });
    const [state, setState] = store({ f: frozen as { v: number } });
    setState(
      produce((draft) => {
        expect(draft.f).toBe(frozen);
        expect(() => {
          draft.f.v = 2;
        }).toThrow(TypeError);
      }),
    );
    expect(unwrap(state).f).toBe(frozen);
    expect(frozen.v).toBe(1);
  });
});

describe('produce: prototype pollution guards', () => {
  const objectProtoNames = Object.getOwnPropertyNames(Object.prototype);
  const arrayProtoNames = Object.getOwnPropertyNames(Array.prototype);
  const functionProtoNames = Object.getOwnPropertyNames(Function.prototype);
  afterEach(() => {
    const protos = [
      [Object.prototype, objectProtoNames],
      [Array.prototype, arrayProtoNames],
      [Function.prototype, functionProtoNames],
    ] as const;
    for (const [proto, names] of protos) {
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
    expect(Object.getOwnPropertyNames(Function.prototype)).toEqual(functionProtoNames);
  };

  test.each([
    ['an object', (): Record<string, unknown> => ({ a: 1 })],
    ['an array', (): Record<string, unknown> => [1, 2] as unknown as Record<string, unknown>],
  ])(
    'in %s draft, inherited __proto__ and constructor read as undefined: data-driven keys cannot reach a global prototype',
    (_, make) => {
      const [state, setState] = store<{ d: Record<string, unknown> }>({ d: make() });
      // the gadget `draft[k1][k2] = v` and `draft[k1][k2][k3] = v` with keys from data
      const keys = JSON.parse('[["__proto__","polluted"],["constructor","prototype","polluted"]]') as string[][];
      for (const path of keys) {
        setState(
          produce((draft) => {
            let target: unknown = draft.d;
            for (let i = 0; i < path.length - 1; i++)
              target = (target as Record<string, unknown> | undefined)?.[path[i]!];
            expect(target).toBeUndefined();
          }),
        );
        expect(() =>
          setState(
            produce((draft) => {
              let target = draft.d as Record<string, unknown>;
              for (let i = 0; i < path.length - 1; i++) target = target[path[i]!] as Record<string, unknown>;
              target[path.at(-1)!] = 1;
            }),
          ),
        ).toThrow(TypeError);
      }
      // the direct forms
      expect(() =>
        setState(
          produce((draft) => {
            (draft.d.__proto__ as Record<string, unknown>).x = 1;
          }),
        ),
      ).toThrow(TypeError);
      expect(() =>
        setState(
          produce((draft) => {
            (draft.d.constructor as { prototype: Record<string, unknown> }).prototype.x = 1;
          }),
        ),
      ).toThrow(TypeError);
      expect(Object.getPrototypeOf(unwrap(state).d)).toBe(
        Array.isArray(unwrap(state).d) ? Array.prototype : Object.prototype,
      );
      unpolluted();
    },
  );

  test('a built-in prototype stored as a value is not handed out by a draft', () => {
    const [, setState] = store<Record<string, unknown>>({ n: { p: Object.prototype } });
    setState(
      produce((draft) => {
        expect((draft.n as Record<string, unknown>).p).toBeUndefined();
      }),
    );
    unpolluted();
  });

  test('array methods still work on an array draft (map, filter, slice, splice, concat)', () => {
    const [state, setState] = store({ list: [1, 2, 3, 4] });
    let mapped: number[] = [];
    let filtered: number[] = [];
    let sliced: number[] = [];
    let removed: number[] = [];
    let concatenated: number[] = [];
    setState(
      produce((draft) => {
        mapped = draft.list.map((x) => x * 2);
        filtered = draft.list.filter((x) => x % 2 === 0);
        sliced = draft.list.slice(1, 3);
        removed = draft.list.splice(0, 1);
        concatenated = draft.list.concat([9]);
      }),
    );
    for (const result of [mapped, filtered, sliced, removed, concatenated]) {
      expect(Object.getPrototypeOf(result)).toBe(Array.prototype);
      expect(Array.isArray(result)).toBe(true);
    }
    expect(mapped).toEqual([2, 4, 6, 8]);
    expect(filtered).toEqual([2, 4]);
    expect(sliced).toEqual([2, 3]);
    expect(removed).toEqual([1]);
    expect(concatenated).toEqual([2, 3, 4, 9]);
    expect(unwrap(state).list).toEqual([2, 3, 4]);
    // an own constructor key on data is an ordinary key
    const [obj, setObj] = store<Record<string, unknown>>({ constructor: { name: 'own' } });
    setObj(
      produce((draft) => {
        (draft.constructor as { name: string }).name = 'changed';
      }),
    );
    expect(unwrap(obj).constructor).toEqual({ name: 'changed' });
    unpolluted();
  });

  test('JSON-parsed __proto__ and constructor data written through a draft stay own keys', () => {
    const [state, setState] = store<Record<string, unknown>>({ list: [] });
    const keys: string[][] = [];
    watchEffect(() => {
      keys.push(Object.keys(state));
    });
    setState(
      produce((draft) => {
        Object.assign(draft, JSON.parse('{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":1}}}'));
        draft.user = JSON.parse('{"__proto__":{"isAdmin":true}}');
        (draft.list as unknown[]).push(JSON.parse('{"__proto__":{"isAdmin":true}}'));
      }),
    );
    const raw = unwrap(state);
    expect(Object.getPrototypeOf(raw)).toBe(Object.prototype);
    expect(Object.hasOwn(raw, '__proto__')).toBe(true);
    expect(Object.hasOwn(raw, 'constructor')).toBe(true);
    expect(state.isAdmin).toBeUndefined();
    expect(keys.at(-1)).toEqual(['list', '__proto__', 'constructor', 'user']);
    expect(Object.getPrototypeOf(raw.user)).toBe(Object.prototype);
    expect((raw.list as object[])[0]).toEqual(JSON.parse('{"__proto__":{"isAdmin":true}}'));
    // writing into the own __proto__ object through the draft changes only that object
    setState(
      produce((draft) => {
        (draft.__proto__ as Record<string, unknown>).polluted = 1;
        (draft.constructor as { prototype: Record<string, unknown> }).prototype.isAdmin = true;
      }),
    );
    expect((raw.__proto__ as Record<string, unknown>).polluted).toBe(1);
    unpolluted();
  });

  test('a draft rejects built-in prototypes, defineProperty, setPrototypeOf and preventExtensions', () => {
    const [state, setState] = store<Record<string, unknown>>({ a: {} });
    const builtin = /built-in prototype cannot be stored/;
    const unsupported = /produce draft does not support/;
    expect(() =>
      setState(
        produce((draft) => {
          draft.x = Object.prototype;
        }),
      ),
    ).toThrow(builtin);
    expect(() =>
      setState(
        produce((draft) => {
          draft.y = Array.prototype;
        }),
      ),
    ).toThrow(builtin);
    expect(() =>
      setState(
        produce((draft) => {
          Object.defineProperty(draft, 'z', { get: () => 1 });
        }),
      ),
    ).toThrow(unsupported);
    expect(() =>
      setState(
        produce((draft) => {
          Object.setPrototypeOf(draft.a as object, { polluted: 1 });
        }),
      ),
    ).toThrow(unsupported);
    expect(() =>
      setState(
        produce((draft) => {
          Object.freeze(draft);
        }),
      ),
    ).toThrow(unsupported);
    const raw = unwrap(state);
    expect(Object.keys(raw)).toEqual(['a']);
    expect(Object.getPrototypeOf(raw.a)).toBe(Object.prototype);
    expect(Object.isFrozen(raw)).toBe(false);
    unpolluted();
  });
});
