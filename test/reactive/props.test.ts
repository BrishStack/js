import { describe, expect, expectTypeOf, test } from 'vitest';
import { createRoot } from '../../src/reactive/owner.js';
import { children, mergeProps, splitProps } from '../../src/reactive/props.js';
import { effect, signal } from '../../src/reactive/signal.js';

describe('mergeProps', () => {
  test('mergeProps preserves getters: a getter source is not evaluated until read, and reads stay reactive', () => {
    const [a, setA] = signal(1);
    let reads = 0;
    const merged = mergeProps(
      { x: 0 },
      {
        get x() {
          reads++;
          return a();
        },
      },
    );
    expect(reads).toBe(0);
    const seen: number[] = [];
    createRoot(() =>
      effect(() => {
        seen.push(merged.x);
      }),
    );
    expect(seen).toEqual([1]);
    setA(2);
    expect(seen).toEqual([1, 2]);
    expect(reads).toBe(2);
  });

  test('a later source wins; undefined in a later source does not override', () => {
    const merged = mergeProps({ a: 1, b: 2, c: 3 }, { b: 20, c: undefined as number | undefined });
    expect(merged.a).toBe(1);
    expect(merged.b).toBe(20);
    expect(merged.c).toBe(3);
    expect(Object.keys(merged).sort()).toEqual(['a', 'b', 'c']);
  });

  test('an undefined-valued later getter falls through to the earlier source at read time', () => {
    const [v, setV] = signal<number | undefined>(undefined);
    const merged = mergeProps(
      { n: 1 },
      {
        get n() {
          return v();
        },
      },
    );
    const seen: unknown[] = [];
    createRoot(() =>
      effect(() => {
        seen.push(merged.n);
      }),
    );
    setV(5);
    setV(undefined);
    expect(seen).toEqual([1, 5, 1]);
  });

  test('a shadowed getter that throws is never read when a later source defines the key', () => {
    const merged = mergeProps(
      {
        get x(): number {
          throw new Error('boom');
        },
      },
      { x: 2 },
    );
    expect(merged.x).toBe(2);
    const onlyThrowing = mergeProps({
      get x(): number {
        throw new Error('boom');
      },
    });
    expect(() => onlyThrowing.x).toThrow('boom');
  });

  test('symbol keys are merged', () => {
    const s = Symbol('s');
    const merged = mergeProps({ [s]: 1 }, { [s]: 2 });
    expect(merged[s]).toBe(2);
    expect(Object.getOwnPropertySymbols(merged)).toEqual([s]);
  });

  test('null, undefined and false sources are skipped', () => {
    const merged = mergeProps({ a: 1 }, null, undefined, false, { b: 2 });
    expect(merged.a).toBe(1);
    expect(merged.b).toBe(2);
    expect(Object.keys(merged)).toEqual(['a', 'b']);
  });

  test('merged types: later sources override earlier ones', () => {
    const merged = mergeProps({ a: 1, b: 'x' }, { b: 2, c: true });
    expectTypeOf(merged.a).toEqualTypeOf<number>();
    expectTypeOf(merged.b).toEqualTypeOf<number>();
    expectTypeOf(merged.c).toEqualTypeOf<boolean>();
  });
});

describe('splitProps', () => {
  test('splitProps keeps getters lazy and reactive in both halves', () => {
    const [a, setA] = signal(1);
    const [b, setB] = signal(10);
    let reads = 0;
    const props = {
      get a() {
        reads++;
        return a();
      },
      get b() {
        return b();
      },
    };
    const [picked, rest] = splitProps(props, ['a']);
    expect(reads).toBe(0);
    const seen: number[] = [];
    createRoot(() =>
      effect(() => {
        seen.push(picked.a + rest.b);
      }),
    );
    expect(seen).toEqual([11]);
    setA(2);
    setB(20);
    expect(seen).toEqual([11, 12, 22]);
  });

  test('splitProps rest excludes the picked keys; picked and rest never share a key', () => {
    const s = Symbol('s');
    const props = { a: 1, b: 2, c: 3, [s]: 4 };
    const [g1, g2, rest] = splitProps(props, ['a', 'b'], ['b', s]);
    expect(Reflect.ownKeys(g1)).toEqual(['a', 'b']);
    expect(Reflect.ownKeys(g2)).toEqual([s]);
    expect(Reflect.ownKeys(rest)).toEqual(['c']);
    expect(g2[s]).toBe(4);
  });

  test('splitProps does not read a throwing getter until it is accessed', () => {
    const props = {
      ok: 1,
      get bad(): number {
        throw new Error('boom');
      },
    };
    const [picked, rest] = splitProps(props, ['bad']);
    expect(rest.ok).toBe(1);
    expect(() => picked.bad).toThrow('boom');
  });

  test('splitProps types', () => {
    const props = { a: 1, b: 'x', c: true };
    const [one, rest] = splitProps(props, ['a', 'b']);
    expectTypeOf(one).toEqualTypeOf<Pick<typeof props, 'a' | 'b'>>();
    expectTypeOf(rest).toEqualTypeOf<Omit<typeof props, 'a' | 'b'>>();
    const [g1, g2, r2] = splitProps(props, ['a'], ['b']);
    expectTypeOf(g1).toEqualTypeOf<Pick<typeof props, 'a'>>();
    expectTypeOf(g2).toEqualTypeOf<Pick<typeof props, 'b'>>();
    expectTypeOf(r2).toEqualTypeOf<Omit<typeof props, 'a' | 'b'>>();
  });
});

describe('children', () => {
  test('children resolves a function returning a function returning an array', () => {
    const resolved = children(() => () => () => [1, () => 2, [() => () => 3]]);
    expect(resolved()).toEqual([1, 2, [3]]);
  });

  test('children memoises: the source runs once for repeated reads and again only when its dependencies change', () => {
    const [n, setN] = signal(1);
    let runs = 0;
    const resolved = createRoot(() =>
      children(() => {
        runs++;
        return n();
      }),
    );
    resolved();
    resolved();
    resolved.toArray();
    expect(runs).toBe(1);
    setN(2);
    expect(resolved()).toBe(2);
    expect(runs).toBe(2);
  });

  test('a signal read inside a nested children function re-runs the memo', () => {
    const [n, setN] = signal('a');
    const resolved = createRoot(() => children(() => () => n()));
    expect(resolved()).toBe('a');
    setN('b');
    expect(resolved()).toBe('b');
  });

  test('toArray flattens and drops null, undefined, true and false', () => {
    const resolved = children(() => [1, null, [undefined, 'a', [true, false, () => 0]], 2]);
    expect(resolved.toArray()).toEqual([1, 'a', 0, 2]);
    expect(children(() => null).toArray()).toEqual([]);
    expect(children(() => 'x').toArray()).toEqual(['x']);
  });
});
