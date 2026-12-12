import { describe, expect, test } from 'vitest';
import { mapArray } from '../../src/reactive/arrays.js';
import { catchError, createRoot } from '../../src/reactive/owner.js';
import { effect, memo, renderEffect, signal } from '../../src/reactive/signal.js';
import { produce, store, unwrap } from '../../src/store/index.js';

/**
 * A memo may write a signal it has already read in the same run (normalising,
 * lazy caches). It then re-runs until it settles, so its readers never keep a
 * value computed from old input and never stop hearing later writes (R25).
 */
describe('a memo that writes a signal it read', () => {
  test('a normalising memo read by a renderEffect: the effect sees every later write', () => {
    const [s, setS] = signal(' a ');
    let memoRuns = 0;
    const trimmed = memo(() => {
      memoRuns++;
      const v = s();
      if (v !== v.trim()) setS(v.trim());
      return v.trim();
    });
    const seen: string[] = [];
    createRoot(() =>
      renderEffect(() => {
        seen.push(trimmed());
      }),
    );
    expect(seen).toEqual(['a']);
    expect(s()).toBe('a');
    setS('b');
    setS(' c ');
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(s()).toBe('c');
    setS('d');
    expect(seen).toEqual(['a', 'b', 'c', 'd']);
    // ' a ' and ' c ' each take two runs, 'b' and 'd' one.
    expect(memoRuns).toBe(6);
  });

  test('a lazy-init cache memo read by an effect sees its own cache filled', () => {
    const [cache, setCache] = signal<{ k: string } | null>(null);
    const [key, setKey] = signal('a');
    let memoRuns = 0;
    const m = memo(() => {
      memoRuns++;
      const k = key();
      const c = cache();
      if (c?.k !== k) setCache({ k });
      return `${k}:${c?.k ?? '-'}`;
    });
    const seen: string[] = [];
    effect(() => {
      seen.push(m());
    });
    expect(seen).toEqual(['a:a']);
    setKey('b');
    setKey('c');
    expect(seen).toEqual(['a:a', 'b:b', 'c:c']);
    expect(memoRuns).toBe(6);
  });

  test('a memo writing the source of a memo it read (one level removed) settles, and its reader keeps updating', () => {
    const [s, setS] = signal(20);
    const doubled = memo(() => s() * 2);
    let clampRuns = 0;
    const clamped = memo(() => {
      clampRuns++;
      const v = doubled();
      if (v > 10) setS(5);
      return v;
    });
    const seen: number[] = [];
    // The effect's first run reads `clamped` for the first time, so it is mid-run when `s` changes.
    effect(() => {
      seen.push(clamped());
    });
    expect(s()).toBe(5);
    expect(seen).toEqual([10]);
    setS(3);
    expect(seen).toEqual([10, 6]);
    setS(20);
    expect(s()).toBe(5);
    expect(seen).toEqual([10, 6, 10]);
    setS(4);
    expect(seen).toEqual([10, 6, 10, 8]);
    expect(clampRuns).toBe(6);
  });

  test('mapArray whose mapFn pushes to its own source store array: the effect sees the pushed row and later pushes', () => {
    const [state, setState] = store({ items: [1, 2] });
    const mapped: number[] = [];
    const outs: string[] = [];
    createRoot(() => {
      const rows = mapArray(
        () => state.items,
        (x) => {
          mapped.push(x);
          if (x === 2)
            setState(
              'items',
              produce((a) => {
                if (!a.includes(3)) a.push(3);
              }),
            );
          return x * 10;
        },
      );
      effect(() => {
        outs.push(rows().join(','));
      });
    });
    expect(outs).toEqual(['10,20,30']);
    setState(
      'items',
      produce((a) => a.push(4)),
    );
    expect(outs).toEqual(['10,20,30', '10,20,30,40']);
    expect(unwrap(state).items).toEqual([1, 2, 3, 4]);
    expect(mapped).toEqual([1, 2, 3, 4]);
  });

  test.each([
    ['by identity', undefined],
    ['by key', (x: number) => x],
  ])('mapArray (%s) whose mapFn inserts before its own item: rows and keys stay in step', (_, key) => {
    const [state, setState] = store({ items: [1, 2] });
    const mapped: number[] = [];
    const outs: string[] = [];
    createRoot(() => {
      const rows = mapArray(
        () => state.items,
        (x) => {
          mapped.push(x);
          if (x === 2)
            setState(
              'items',
              produce((a) => {
                if (!a.includes(0)) a.unshift(0);
              }),
            );
          return x * 10;
        },
        key ? { key } : undefined,
      );
      effect(() => {
        outs.push(rows().join(','));
      });
    });
    expect(outs).toEqual(['0,10,20']);
    expect(mapped).toEqual([1, 2, 0]);
    setState(
      'items',
      produce((a) => a.push(3)),
    );
    expect(outs).toEqual(['0,10,20', '0,10,20,30']);
    setState(
      'items',
      produce((a) => a.shift()),
    );
    expect(outs.at(-1)).toBe('10,20,30');
    expect(mapped).toEqual([1, 2, 0, 3]);
  });

  test('a memo that writes a signal while another reader checks its sources: the reader re-checks what it checked before', () => {
    const [s, setS] = signal(1);
    const [t, setT] = signal(0);
    const a = memo(() => s());
    // `b` writes a signal it does not read, and its own value does not change.
    const b = memo(() => {
      if (t() > 5) setS(100);
      return 0;
    });
    let sumRuns = 0;
    const sum = memo(() => {
      sumRuns++;
      return a() + b();
    });
    const seen: number[] = [];
    effect(() => {
      seen.push(sum());
    });
    expect(seen).toEqual([1]);
    // The effect checks `sum`, which checks `a` (unchanged) and then runs `b`, whose
    // write makes `a` stale again after it was checked.
    setT(10);
    expect(seen).toEqual([1, 100]);
    setS(7);
    expect(seen).toEqual([1, 100, 7]);
    expect(sumRuns).toBe(3);
  });

  test.each(['effect', 'memo'] as const)(
    "two memos that write each other's source and never change value: a %s reader fails with /keeps invalidating/ instead of hanging",
    (readerKind) => {
      const [a, setA] = signal(0);
      const [b, setB] = signal(0);
      const [go, setGo] = signal(false);
      let xRuns = 0;
      let yRuns = 0;
      const x = memo(() => {
        xRuns++;
        const v = a();
        if (go()) setB(v + 1);
        return 0;
      });
      const y = memo(() => {
        yRuns++;
        const v = b();
        if (go()) setA(v + 1);
        return 0;
      });
      const seen: number[] = [];
      if (readerKind === 'memo') {
        const z = memo(() => x() + y());
        effect(() => {
          seen.push(z());
        });
      } else {
        effect(() => {
          seen.push(x() + y());
        });
      }
      expect(() => setGo(true)).toThrow(/keeps invalidating/);
      expect(xRuns).toBeLessThan(1000);
      expect(yRuns).toBeLessThan(1000);
      expect(seen).toEqual([0]);
      // The engine is still usable: an unrelated signal and effect work.
      const [other, setOther] = signal(1);
      const others: number[] = [];
      effect(() => {
        others.push(other());
      });
      setOther(2);
      expect(others).toEqual([1, 2]);
      // Once the memos stop writing, the next write reaches the reader again.
      setGo(false);
      setA(5);
      expect(seen.at(-1)).toBe(0);
      const runsBefore = xRuns;
      setA(6);
      expect(xRuns).toBe(runsBefore + 1);
    },
    5000,
  );

  test('a memo that writes a signal it read and then throws surfaces its own error at once', () => {
    const [s, setS] = signal(0);
    let runs = 0;
    const m = memo(() => {
      runs++;
      const v = s();
      setS(v + 1);
      if (v >= 0) throw new Error('my own error');
      return v;
    });
    expect(() => m()).toThrow('my own error');
    expect(runs).toBe(1);
    const errors: string[] = [];
    const seen: number[] = [];
    createRoot(() =>
      catchError(
        () =>
          effect(() => {
            seen.push(m());
          }),
        (err) => errors.push((err as Error).message),
      ),
    );
    // The write left it stale, so this read ran it again (and it threw again).
    expect(errors).toEqual(['my own error']);
    expect(seen).toEqual([]);
    expect(runs).toBe(2);
  });

  test('a memo that never settles throws /memo keeps invalidating itself/ after a bounded number of runs', () => {
    const [s, setS] = signal(0);
    let runs = 0;
    const m = memo(() => {
      runs++;
      const v = s();
      setS(v + 1);
      return v;
    });
    expect(() => m()).toThrow(/memo keeps invalidating itself/);
    expect(runs).toBe(100);
  });

  test('the bounded error goes to a catchError handler, and the reader recovers once the memo settles', () => {
    const [s, setS] = signal(0);
    const [spin, setSpin] = signal(true);
    const m = memo(() => {
      const v = s();
      if (spin()) setS(v + 1);
      return v;
    });
    const errors: string[] = [];
    const seen: number[] = [];
    createRoot(() =>
      catchError(
        () =>
          effect(() => {
            seen.push(m());
          }),
        (err) => errors.push((err as Error).message),
      ),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/memo keeps invalidating itself/);
    expect(seen).toEqual([]);
    setSpin(false);
    expect(seen).toEqual([s()]);
    setS(-1);
    expect(seen.at(-1)).toBe(-1);
  });

  test('a memo that settles after several runs is fine', () => {
    const [s, setS] = signal(0);
    let runs = 0;
    const m = memo(() => {
      runs++;
      const v = s();
      if (v < 50) setS(v + 1);
      return v;
    });
    const seen: number[] = [];
    effect(() => {
      seen.push(m());
    });
    expect(seen).toEqual([50]);
    expect(runs).toBe(51);
  });

  test('a memo source that writes a signal and then throws during a CHECK walk: later writes still reach the reader', () => {
    const [t, setT] = signal(0);
    const [s, setS] = signal(0);
    const read = memo(() => s());
    const failing = memo(() => {
      if (t() === 1) {
        setS(100);
        throw new Error('boom');
      }
      return t();
    });
    const errors: string[] = [];
    const seen: number[] = [];
    createRoot(() => {
      catchError(
        () => {
          effect(() => {
            seen.push(read());
            failing();
          });
        },
        (err) => errors.push((err as Error).message),
      );
    });
    expect(seen).toEqual([0]);
    setT(1);
    expect(errors).toEqual(['boom']);
    expect(seen).toEqual([0]);
    setS(5);
    expect(seen).toEqual([0, 5]);
  });

  test('a memo source that disposes its reader during a CHECK walk: the scan still visits the next source', () => {
    const [s, setS] = signal(0);
    let disposeReader = () => {};
    let bRuns = 0;
    const a = memo(() => {
      const v = s();
      if (v === 1) disposeReader();
      return v;
    });
    const b = memo(() => {
      bRuns++;
      return s();
    });
    createRoot((dispose) => {
      disposeReader = dispose;
      effect(() => {
        a();
        b();
      });
    });
    expect(bRuns).toBe(1);
    setS(1);
    expect(bRuns).toBe(2);
  });
});
