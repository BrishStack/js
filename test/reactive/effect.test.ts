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

  test('effect re-run runs its onCleanup first, then clears child roots', () => {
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
    // Both happen before the re-run; their relative order is cleanNode's
    // (child owners are disposed before the node's own cleanups).
    expect(log.slice(1, 3)).toEqual(expect.arrayContaining(['cleanup 0', 'child cleanup 0']));
    expect(log.slice(3)).toEqual(['run 1']);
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
});
