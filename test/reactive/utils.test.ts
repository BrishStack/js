import { describe, expect, expectTypeOf, test } from 'vitest';
import { createRoot } from '../../src/reactive/owner.js';
import { createSelector, createUniqueId, on, watch } from '../../src/reactive/utils.js';
import { effect, memo, signal } from '../../src/reactive/signal.js';
import type { Accessor } from '../../src/reactive/types.js';

describe('on', () => {
  test('on tracks only its deps; reads inside fn are untracked', () => {
    const [a, setA] = signal(1);
    const [b, setB] = signal(10);
    const seen: number[] = [];
    effect(
      on(a, (value) => {
        seen.push(value + b());
      }),
    );
    setB(20);
    expect(seen).toEqual([11]);
    setA(2);
    expect(seen).toEqual([11, 22]);
  });

  test('on with defer skips the first run', () => {
    const [a, setA] = signal(1);
    const seen: Array<number | undefined> = [];
    effect(
      on(
        a,
        (value) => {
          seen.push(value);
          return value;
        },
        { defer: true },
      ),
    );
    expect(seen).toEqual([]);
    setA(2);
    expect(seen).toEqual([2]);
  });

  test('on with an array of deps passes an array of values', () => {
    const [a, setA] = signal(1);
    const [b] = signal('x');
    const seen: unknown[] = [];
    effect(
      on([a, b], (values, prevValues) => {
        seen.push([values, prevValues]);
      }),
    );
    setA(2);
    expect(seen).toEqual([
      [[1, 'x'], undefined],
      [
        [2, 'x'],
        [1, 'x'],
      ],
    ]);
  });
});

describe('on: previous values and types', () => {
  test('under memo, fn gets its own previous return value (R23)', () => {
    const [a, setA] = signal(1);
    const prevs: Array<number | undefined> = [];
    const total = memo(
      on(a, (value, _prevInput, prev: number | undefined) => {
        prevs.push(prev);
        return (prev ?? 0) + value;
      }),
    );
    expect(total()).toBe(1);
    setA(2);
    expect(total()).toBe(3);
    setA(10);
    expect(total()).toBe(13);
    expect(prevs).toEqual([undefined, 1, 3]);
  });

  test('under effect, fn gets its own previous return value (R23)', () => {
    const [a, setA] = signal('x');
    const calls: Array<[string, string | undefined, string | undefined]> = [];
    effect(
      on(a, (value, prevInput, prev: string | undefined) => {
        calls.push([value, prevInput, prev]);
        return `${prev ?? ''}${value}`;
      }),
    );
    setA('y');
    setA('z');
    expect(calls).toEqual([
      ['x', undefined, undefined],
      ['y', 'x', 'x'],
      ['z', 'y', 'xy'],
    ]);
  });

  test('with defer the skipped first run returns nothing, so the first call gets no previous value', () => {
    const [a, setA] = signal(1);
    const prevs: Array<number | undefined> = [];
    effect(
      on(
        a,
        (value, _prevInput, prev: number | undefined) => {
          prevs.push(prev);
          return value * 100;
        },
        { defer: true },
      ),
    );
    setA(2);
    setA(3);
    expect(prevs).toEqual([undefined, 200]);
  });

  test('an explicit previous value passed by the caller is still honoured', () => {
    const [a] = signal(5);
    const wrapped = on(a, (value, _prevInput, prev: number | undefined) => value + (prev ?? 0));
    expect(wrapped(100)).toBe(105);
    expect(wrapped(1)).toBe(6);
    expect(wrapped()).toBe(11);
  });

  test('an array of deps types the input as a tuple of their values', () => {
    const [a, setA] = signal(1);
    const [b, setB] = signal('x');
    const seen: string[] = [];
    effect(
      on([a, b], ([n, s], prevInput) => {
        expectTypeOf(n).toEqualTypeOf<number>();
        expectTypeOf(s).toEqualTypeOf<string>();
        expectTypeOf(prevInput).toEqualTypeOf<readonly [number, string] | undefined>();
        seen.push(`${n.toFixed(0)}${s.toUpperCase()}`);
      }),
    );
    const calls: string[] = [];
    watch([a, b], ([n, s], prev) => {
      expectTypeOf(n).toEqualTypeOf<number>();
      expectTypeOf(s).toEqualTypeOf<string>();
      expectTypeOf(prev).toEqualTypeOf<readonly [number, string] | undefined>();
      calls.push(`${prev?.[0] ?? '-'}${prev?.[1] ?? '-'}>${n}${s}`);
    });
    setA(2);
    setB('y');
    expect(seen).toEqual(['1X', '2X', '2Y']);
    expect(calls).toEqual(['1x>2x', '2x>2y']);
    // A single accessor still gives its plain value.
    watch(a, (next, prev) => {
      expectTypeOf(next).toEqualTypeOf<number>();
      expectTypeOf(prev).toEqualTypeOf<number | undefined>();
    });
    const deps: Accessor<number>[] = [a, a];
    watch(deps, (values) => {
      expectTypeOf(values).toEqualTypeOf<number[]>();
    });
  });
});

describe('watch', () => {
  test('watch skips the initial run by default and runs it with immediate', () => {
    const [a, setA] = signal(1);
    const calls: number[] = [];
    watch(a, (next) => {
      calls.push(next);
    });
    expect(calls).toEqual([]);
    setA(2);
    expect(calls).toEqual([2]);
    const immediateCalls: number[] = [];
    watch(
      a,
      (next) => {
        immediateCalls.push(next);
      },
      { immediate: true },
    );
    expect(immediateCalls).toEqual([2]);
  });

  test('watch callback receives next and previous', () => {
    const [a, setA] = signal(1);
    const calls: Array<[number, number | undefined]> = [];
    watch(
      a,
      (next, prev) => {
        calls.push([next, prev]);
      },
      { immediate: true },
    );
    setA(2);
    setA(3);
    expect(calls).toEqual([
      [1, undefined],
      [2, 1],
      [3, 2],
    ]);
  });

  test('watch callback is untracked', () => {
    const [a, setA] = signal(1);
    const [b, setB] = signal(0);
    let runs = 0;
    watch(a, () => {
      b();
      runs++;
    });
    setA(2);
    setB(1);
    expect(runs).toBe(1);
  });

  test('watch returns a dispose', () => {
    const [a, setA] = signal(1);
    let runs = 0;
    const dispose = watch(a, () => {
      runs++;
    });
    setA(2);
    dispose();
    setA(3);
    expect(runs).toBe(1);
  });

  test('watch is disposed with its owner', () => {
    const [a, setA] = signal(1);
    let runs = 0;
    const disposeRoot = createRoot((dispose) => {
      watch(a, () => {
        runs++;
      });
      return dispose;
    });
    setA(2);
    disposeRoot();
    setA(3);
    expect(runs).toBe(1);
  });
});

describe('createSelector', () => {
  test("createSelector: changing the selected key notifies only the old and new key's subscribers (count effect runs on 1000 keys: exactly 2)", () => {
    const [selected, setSelected] = signal(0);
    let runs = 0;
    const flags: boolean[] = [];
    createRoot(() => {
      const isSelected = createSelector(selected);
      for (let i = 0; i < 1000; i++) {
        effect(() => {
          flags[i] = isSelected(i);
          runs++;
        });
      }
    });
    expect(runs).toBe(1000);
    runs = 0;
    setSelected(5);
    expect(runs).toBe(2);
    expect(flags[0]).toBe(false);
    expect(flags[5]).toBe(true);
    expect(flags.filter(Boolean)).toHaveLength(1);
  });

  test('createSelector cleans up key entries when subscribers dispose', () => {
    const [selected, setSelected] = signal(1);
    let runs = 0;
    createRoot(() => {
      const isSelected = createSelector(selected);
      const dispose = effect(() => {
        isSelected(1);
        runs++;
      });
      dispose();
    });
    runs = 0;
    setSelected(2);
    expect(runs).toBe(0);
  });

  test('createSelector with a custom equals', () => {
    const [selected, setSelected] = signal(5);
    const seen: boolean[] = [];
    createRoot(() => {
      const atLeast = createSelector(selected, (key: number, value: number) => key <= value);
      effect(() => {
        seen.push(atLeast(3));
      });
    });
    expect(seen).toEqual([true]);
    setSelected(2);
    expect(seen).toEqual([true, false]);
    setSelected(4);
    expect(seen).toEqual([true, false, true]);
  });
});

describe('createUniqueId', () => {
  test('createUniqueId increments per root and two separate roots with the same prefix produce the same sequence', () => {
    const ids = (): string[] =>
      createRoot(() => [createUniqueId(), createUniqueId(), createUniqueId()], { prefix: 'p' });
    const first = ids();
    const second = ids();
    expect(second).toEqual(first);
    expect(new Set(first).size).toBe(3);
    expect(first.every((id) => id.startsWith('p'))).toBe(true);
  });
});
