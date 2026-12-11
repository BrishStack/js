import { describe, expect, test } from 'vitest';
import { effect, memo, signal, untrack } from '../../src/reactive/signal.js';
import type { Accessor } from '../../src/reactive/types.js';

describe('signal', () => {
  test('reads and writes', () => {
    const [count, setCount] = signal(1);
    expect(count()).toBe(1);
    expect(setCount(2)).toBe(2);
    expect(count()).toBe(2);
  });

  test('setter with a function updates from the previous value', () => {
    const [count, setCount] = signal(1);
    expect(setCount((prev) => prev + 1)).toBe(2);
    expect(count()).toBe(2);

    // A function argument is always an updater, so a signal that holds a
    // function stores it by returning it from an updater.
    const fn = (): string => 'stored';
    const [held, setHeld] = signal<() => string>(() => 'initial');
    setHeld(() => fn);
    expect(held()).toBe(fn);
  });

  test('equal writes (Object.is) do not notify; NaN equals NaN', () => {
    const [value, setValue] = signal(NaN);
    let runs = 0;
    effect(() => {
      value();
      runs++;
    });
    expect(runs).toBe(1);
    setValue(NaN);
    expect(runs).toBe(1);
    setValue(1);
    setValue(1);
    expect(runs).toBe(2);
  });

  test('equals: false always notifies', () => {
    const [value, setValue] = signal(1, { equals: false });
    let runs = 0;
    effect(() => {
      value();
      runs++;
    });
    setValue(1);
    setValue(1);
    expect(runs).toBe(3);
  });

  test('custom equals', () => {
    const [value, setValue] = signal({ id: 1, label: 'a' }, { equals: (a, b) => a.id === b.id });
    let runs = 0;
    effect(() => {
      value();
      runs++;
    });
    setValue({ id: 1, label: 'b' });
    expect(runs).toBe(1);
    expect(value().label).toBe('a');
    setValue({ id: 2, label: 'c' });
    expect(runs).toBe(2);
    expect(value().label).toBe('c');
  });
});

describe('memo', () => {
  test('memo caches until a dependency changes', () => {
    const [count, setCount] = signal(1);
    let computations = 0;
    const double = memo(() => {
      computations++;
      return count() * 2;
    });
    expect(computations).toBe(0); // lazy: nothing computed before the first read
    expect(double()).toBe(2);
    expect(double()).toBe(2);
    expect(computations).toBe(1);
    setCount(5);
    expect(computations).toBe(1); // stale memos recompute only when read
    expect(double()).toBe(10);
    expect(double()).toBe(10);
    expect(computations).toBe(2);
  });

  test('memo does not notify when its value is unchanged', () => {
    const [count, setCount] = signal(2);
    const isEven = memo(() => count() % 2 === 0);
    let runs = 0;
    effect(() => {
      isEven();
      runs++;
    });
    setCount(4);
    expect(runs).toBe(1);
    setCount(5);
    expect(runs).toBe(2);
  });

  test('dynamic dependencies: a memo stops tracking a branch it no longer reads', () => {
    const [useA, setUseA] = signal(true);
    const [a, setA] = signal('a');
    const [b, setB] = signal('b');
    let computations = 0;
    const picked = memo(() => {
      computations++;
      return useA() ? a() : b();
    });
    let runs = 0;
    effect(() => {
      picked();
      runs++;
    });
    expect(computations).toBe(1);
    setB('b2'); // not read yet
    expect(computations).toBe(1);
    setUseA(false);
    expect(picked()).toBe('b2');
    expect(computations).toBe(2);
    setA('a2'); // no longer read
    expect(computations).toBe(2);
    expect(runs).toBe(2);
  });

  test('a → (b, c) → d: d runs once per write and never sees b new with c old', () => {
    const [a, setA] = signal(1);
    const b = memo(() => a() + 1);
    const c = memo(() => a() * 10);
    const seen: [number, number][] = [];
    const d = memo(() => {
      seen.push([b(), c()]);
      return b() + c();
    });
    const effectSeen: number[] = [];
    effect(() => {
      effectSeen.push(d());
    });
    expect(seen).toEqual([[2, 10]]);
    setA(2);
    setA(3);
    expect(seen).toEqual([
      [2, 10],
      [3, 20],
      [4, 30],
    ]);
    expect(effectSeen).toEqual([12, 23, 34]);
  });

  test('memo chain 1000 deep updates without stack overflow', () => {
    const [head, setHead] = signal(0);
    let tail: Accessor<number> = head;
    for (let i = 0; i < 1000; i++) {
      const previous = tail;
      tail = memo(() => previous() + 1);
    }
    const last = tail;
    let observed = -1;
    effect(() => {
      observed = last();
    });
    expect(observed).toBe(1000);
    setHead(1);
    expect(observed).toBe(1001);
  });
});

describe('untrack', () => {
  test('untrack reads without subscribing', () => {
    const [tracked, setTracked] = signal(1);
    const [ignored, setIgnored] = signal(1);
    const seen: number[] = [];
    effect(() => {
      tracked();
      seen.push(untrack(ignored));
    });
    setIgnored(2);
    expect(seen).toEqual([1]);
    setTracked(2);
    expect(seen).toEqual([1, 2]);
  });
});
