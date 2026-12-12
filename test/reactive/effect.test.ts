import { describe, expect, test } from 'vitest';
import { catchError, createRoot, onCleanup, onMount } from '../../src/reactive/owner.js';
import { batch, effect, memo, renderEffect, signal } from '../../src/reactive/signal.js';
import type { Accessor } from '../../src/reactive/types.js';

describe('effect scheduling', () => {
  test('effect runs once before effect() returns at top level', () => {
    const log: string[] = [];
    effect(() => {
      log.push('effect');
    });
    log.push('after');
    expect(log).toEqual(['effect', 'after']);
  });

  test('effect created inside createRoot runs after the root fn returns, after renderEffects', () => {
    const log: string[] = [];
    createRoot(() => {
      effect(() => {
        log.push('effect');
      });
      renderEffect(() => {
        log.push('render');
      });
      log.push('body');
    });
    expect(log).toEqual(['render', 'body', 'effect']);
  });

  test('onMount and effect created in the same root run in creation order, after all renderEffects', () => {
    const log: string[] = [];
    createRoot(() => {
      onMount(() => {
        log.push('mount 1');
      });
      effect(() => {
        log.push('effect 1');
      });
      renderEffect(() => {
        log.push('render 1');
      });
      onMount(() => {
        log.push('mount 2');
      });
      effect(() => {
        log.push('effect 2');
      });
      renderEffect(() => {
        log.push('render 2');
      });
    });
    expect(log).toEqual(['render 1', 'render 2', 'mount 1', 'effect 1', 'mount 2', 'effect 2']);
  });

  test('renderEffect runs immediately at creation and synchronously on update, before user effects of the same flush', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    effect(() => {
      log.push(`effect ${count()}`);
    });
    renderEffect(() => {
      log.push(`render ${count()}`);
    });
    expect(log).toEqual(['effect 0', 'render 0']);
    setCount(1);
    expect(log).toEqual(['effect 0', 'render 0', 'render 1', 'effect 1']);
  });

  test("batch runs effects once at the end, returns fn's value; nested batches flush at the outermost end", () => {
    const [a, setA] = signal(0);
    const [b, setB] = signal(0);
    const log: string[] = [];
    effect(() => {
      log.push(`${a()},${b()}`);
    });
    const result = batch(() => {
      setA(1);
      batch(() => {
        setB(1);
      });
      expect(log).toEqual(['0,0']);
      expect(a()).toBe(1); // reads inside a batch see the new value
      return 'done';
    });
    expect(result).toBe('done');
    expect(log).toEqual(['0,0', '1,1']);
  });

  test('effect re-run disposes child roots first, then runs its own cleanups, then re-runs', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    effect(() => {
      const n = count();
      log.push(`run ${n}`);
      onCleanup(() => log.push(`cleanup ${n}`));
      createRoot(() => {
        onCleanup(() => log.push(`child cleanup ${n}`));
      });
    });
    expect(log).toEqual(['run 0']);
    setCount(1);
    expect(log).toEqual(['run 0', 'child cleanup 0', 'cleanup 0', 'run 1']);
  });

  test('dispose stops an effect and runs its cleanup', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    const dispose = effect(() => {
      log.push(`run ${count()}`);
      onCleanup(() => log.push('cleanup'));
    });
    dispose();
    expect(log).toEqual(['run 0', 'cleanup']);
    setCount(1);
    expect(log).toEqual(['run 0', 'cleanup']);
  });

  test('an effect disposed during a flush before its turn does not run', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    let disposeSecond = (): void => {};
    effect(() => {
      if (count() > 0) disposeSecond();
      log.push(`first ${count()}`);
    });
    disposeSecond = effect(() => {
      log.push(`second ${count()}`);
    });
    setCount(1);
    expect(log).toEqual(['first 0', 'second 0', 'first 1']);
  });

  test('a stale parent effect re-runs (and disposes its child) before the child effect runs', () => {
    const [show, setShow] = signal(true);
    const [item, setItem] = signal<{ x: number } | null>({ x: 1 });
    const seen: number[] = [];
    effect(() => {
      if (show()) {
        effect(() => {
          seen.push(item()!.x);
        });
      }
    });
    expect(seen).toEqual([1]);
    expect(() =>
      batch(() => {
        setItem(null);
        setShow(false);
      }),
    ).not.toThrow();
    expect(seen).toEqual([1]);
  });

  test('a stale parent renderEffect re-runs (and disposes its child) before the child renderEffect runs', () => {
    const [show, setShow] = signal(true);
    const [item, setItem] = signal<{ x: number } | null>({ x: 1 });
    const seen: number[] = [];
    renderEffect(() => {
      if (show()) {
        renderEffect(() => {
          seen.push(item()!.x);
        });
      }
    });
    expect(seen).toEqual([1]);
    expect(() =>
      batch(() => {
        setItem(null);
        setShow(false);
      }),
    ).not.toThrow();
    expect(seen).toEqual([1]);
  });

  test("a root whose fn throws is disposed: its effects and mounts never run, effects queued outside still run, and the root's error is rethrown", () => {
    const [outside, setOutside] = signal(0);
    const [inner, setInner] = signal(0);
    const log: string[] = [];
    effect(() => {
      log.push(`outside ${outside()}`);
    });
    let caught: unknown;
    batch(() => {
      setOutside(1);
      try {
        createRoot(() => {
          effect(() => {
            log.push(`inner effect ${inner()}`);
            throw new Error('effect err');
          });
          onMount(() => {
            log.push('inner mount');
          });
          throw new Error('root err');
        });
      } catch (err) {
        caught = err;
      }
    });
    expect((caught as Error).message).toBe('root err');
    expect(log).toEqual(['outside 0', 'outside 1']);
    setInner(1);
    expect(log).toEqual(['outside 0', 'outside 1']);
  });

  test("a top-level root that throws flushes work queued outside it and rethrows the root's error, not a flush error", () => {
    const [outside, setOutside] = signal(0);
    const log: string[] = [];
    effect(() => {
      log.push(`outside ${outside()}`);
    });
    expect(() =>
      createRoot(() => {
        setOutside(1);
        effect(() => {
          throw new Error('effect err');
        });
        throw new Error('root err');
      }),
    ).toThrow('root err');
    expect(log).toEqual(['outside 0', 'outside 1']);
  });
});

describe('errors and cycles', () => {
  test('an effect that throws with no handler rethrows after the flush, and the next signal write still runs effects', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    effect(() => {
      if (count() === 1) throw new Error('boom');
      log.push(`first ${count()}`);
    });
    effect(() => {
      log.push(`second ${count()}`);
    });
    expect(() => setCount(1)).toThrow('boom');
    expect(log).toEqual(['first 0', 'second 0', 'second 1']);
    setCount(2);
    expect(log).toEqual(['first 0', 'second 0', 'second 1', 'first 2', 'second 2']);
  });

  test('a throw inside catchError goes to the handler and the rest of the flush completes', () => {
    const [count, setCount] = signal(0);
    const log: string[] = [];
    catchError(
      () => {
        effect(() => {
          if (count() === 1) throw new Error('boom');
        });
      },
      (err) => log.push(`handled ${(err as Error).message}`),
    );
    effect(() => {
      log.push(`other ${count()}`);
    });
    setCount(1);
    expect(log).toEqual(['other 0', 'handled boom', 'other 1']);
  });

  test('an effect reading a memo that throws reports to its catchError and re-runs once the memo recovers', () => {
    const [count, setCount] = signal(0);
    const checked = memo(() => {
      if (count() === 1) throw new Error('bad');
      return count();
    });
    const log: unknown[] = [];
    catchError(
      () => {
        effect(() => {
          log.push(checked());
        });
      },
      (err) => log.push((err as Error).message),
    );
    setCount(1);
    setCount(2);
    expect(log).toEqual([0, 'bad', 2]);
  });

  test('when one memo source of an effect throws, its other memo sources are still brought up to date', () => {
    const [s1, setS1] = signal(0);
    const [s2, setS2] = signal(0);
    const m1 = memo(() => {
      if (s1() === 1) throw new Error('bad');
      return s1();
    });
    const m2 = memo(() => s2());
    const log: string[] = [];
    catchError(
      () => {
        effect(() => {
          log.push(`${m1()},${m2()}`);
        });
      },
      () => log.push('err'),
    );
    batch(() => {
      setS1(1);
      setS2(5);
    });
    expect(log).toEqual(['0,0', 'err']);
    setS2(6);
    setS2(7);
    // m2 keeps reaching the effect (what m1 reports after its failure is not pinned here).
    expect(log.slice(2).map((entry) => entry.split(',')[1])).toEqual(['6', '7']);
  });

  test('a child queued ahead of a parent whose memo source throws unhandled still runs, keeps reacting, and the error surfaces from the flush', () => {
    const [s, setS] = signal(0);
    const [t, setT] = signal(0);
    const m = memo(() => {
      if (s() === 1) throw new Error('bad');
      return s();
    });
    const log: string[] = [];
    effect(() => {
      log.push(`parent ${m()}`);
      effect(() => {
        log.push(`child ${t()}`);
      });
    });
    try {
      batch(() => {
        setT(1); // queues the child ahead of the parent
        setS(1);
      });
    } catch (err) {
      log.push(`threw ${(err as Error).message}`);
    }
    setT(2);
    setS(2); // the memo recovers: the parent re-runs and replaces its child
    setT(3);
    expect(log).toEqual([
      'parent 0',
      'child 0',
      'child 1',
      'threw bad',
      'child 2',
      'parent 2',
      'child 2',
      'child 3',
    ]);
  });

  test('a child queued ahead of a parent whose memo source throws into catchError: the handler runs once and the child still runs', () => {
    const [s, setS] = signal(0);
    const [t, setT] = signal(0);
    const m = memo(() => {
      if (s() === 1) throw new Error('bad');
      return s();
    });
    const log: string[] = [];
    catchError(
      () => {
        effect(() => {
          m();
          effect(() => {
            log.push(`child ${t()}`);
          });
        });
      },
      (err) => log.push(`handled ${(err as Error).message}`),
    );
    batch(() => {
      setT(1);
      setS(1);
    });
    setT(2);
    expect(log).toEqual(['child 0', 'handled bad', 'child 1', 'child 2']);
  });

  test('an effect created inside a memo, queued ahead of that memo whose source throws unhandled, still runs and keeps reacting', () => {
    const [s, setS] = signal(0);
    const [t, setT] = signal(0);
    const m = memo(() => {
      if (s() === 1) throw new Error('bad');
      return s();
    });
    const log: string[] = [];
    const owner = memo(() => {
      const value = m();
      effect(() => {
        log.push(`child ${t()}`);
      });
      return value;
    });
    effect(() => {
      owner();
    });
    expect(() =>
      batch(() => {
        setT(1);
        setS(1);
      }),
    ).toThrow('bad');
    setT(2);
    expect(log).toEqual(['child 0', 'child 1', 'child 2']);
  });

  test('a memo reading itself throws an error matching /Cycle detected/', () => {
    const self: Accessor<number> = memo(() => self() + 1);
    expect(() => self()).toThrow(/Cycle detected/);
  });

  test('an effect that always writes a signal it reads throws /Maximum update depth exceeded/ after 10000 flush rounds', () => {
    const [count, setCount] = signal(0);
    let runs = 0;
    expect(() =>
      effect(() => {
        runs++;
        setCount(count() + 1);
      }),
    ).toThrow(/Maximum update depth exceeded/);
    expect(runs).toBe(10000);
    // The scheduler recovered: other effects still run.
    const [other, setOther] = signal(0);
    const seen: number[] = [];
    effect(() => {
      seen.push(other());
    });
    setOther(1);
    expect(seen).toEqual([0, 1]);
  });

  test('after a max-depth abort, the next write reaches an effect behind a memo the abort left stale', () => {
    const [count, setCount] = signal(0);
    const [source, setSource] = signal(0);
    let memoRuns = 0;
    const derived = memo(() => {
      memoRuns++;
      return source();
    });
    const seen: number[] = [];
    effect(() => {
      seen.push(derived());
    });
    expect(() =>
      effect(() => {
        // Writing `source` first queues the innocent effect ahead of this one,
        // so each round dirties `derived` after the innocent effect's turn.
        setSource(count());
        setCount(count() + 1);
      }),
    ).toThrow(/Maximum update depth exceeded/);
    const before = seen.length;
    const runsBefore = memoRuns;
    // The abort left `derived` stale behind an idle effect; the next write still reaches it.
    setSource(-1);
    expect(seen.length).toBe(before + 1);
    expect(seen.at(-1)).toBe(-1);
    setSource(-2);
    expect(seen.slice(before)).toEqual([-1, -2]);
    expect(memoRuns).toBe(runsBefore + 2);
    expect(derived()).toBe(-2);
    expect(memoRuns).toBe(runsBefore + 2);
  });
});
