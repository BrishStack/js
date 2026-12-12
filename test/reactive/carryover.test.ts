import { describe, expect, test } from 'vitest';
import { catchError, createRoot, getOwner, onCleanup, runWithOwner } from '../../src/reactive/owner.js';
import { mergeProps, splitProps } from '../../src/reactive/props.js';
import { batch, effect, memo, renderEffect, signal } from '../../src/reactive/signal.js';
import type { Accessor, Owner } from '../../src/reactive/types.js';
import { store } from '../../src/store/index.js';

/** An owner whose root has already been disposed (as after an `await` in a gone component). */
function disposedOwner(): Owner {
  let owner: Owner | null = null;
  createRoot((dispose) => {
    owner = getOwner();
    dispose();
  });
  return owner!;
}

describe('onCleanup under a disposed owner', () => {
  test('onCleanup registered under an already disposed owner runs immediately', () => {
    const owner = disposedOwner();
    const log: string[] = [];
    runWithOwner(owner, () => {
      onCleanup(() => log.push('cleanup'));
      log.push('after');
    });
    expect(log).toEqual(['cleanup', 'after']);
  });

  test("a cleanup that throws under a disposed owner goes to that owner's handler, or to the caller when none takes it", () => {
    const errors: unknown[] = [];
    let scope: Owner | null = null;
    const dispose = createRoot((d) => {
      catchError(
        () => {
          scope = getOwner();
        },
        (err) => errors.push(err),
      );
      return d;
    });
    dispose();
    runWithOwner(scope, () =>
      onCleanup(() => {
        throw new Error('handled');
      }),
    );
    expect((errors as Error[]).map((e) => e.message)).toEqual(['handled']);

    const owner = disposedOwner();
    expect(() =>
      runWithOwner(owner, () =>
        onCleanup(() => {
          throw new Error('unhandled');
        }),
      ),
    ).toThrow('unhandled');
  });
});

describe('child scope cleanup errors', () => {
  test("a child scope's cleanup error reaches that child's own catchError handler when the parent disposes it", () => {
    const inner: unknown[] = [];
    const outer: unknown[] = [];
    const log: string[] = [];
    const dispose = createRoot((d) => {
      catchError(
        () => {
          catchError(
            () => {
              onCleanup(() => {
                throw new Error('child cleanup');
              });
            },
            (err) => inner.push(err),
          );
          onCleanup(() => log.push('sibling cleanup'));
        },
        (err) => outer.push(err),
      );
      onCleanup(() => log.push('parent cleanup'));
      return d;
    });
    expect(() => dispose()).not.toThrow();
    expect((inner as Error[]).map((e) => e.message)).toEqual(['child cleanup']);
    expect(outer).toEqual([]);
    expect(log).toEqual(['sibling cleanup', 'parent cleanup']);
  });

  test("a child scope's handler that rethrows passes the error to the next handler out, once", () => {
    const outer: unknown[] = [];
    let innerCalls = 0;
    const dispose = createRoot((d) => {
      catchError(
        () => {
          createRoot(() => {
            catchError(
              () => {
                onCleanup(() => {
                  throw new Error('child cleanup');
                });
              },
              (err) => {
                innerCalls++;
                throw new Error(`wrapped: ${(err as Error).message}`);
              },
            );
          });
        },
        (err) => outer.push(err),
      );
      return d;
    });
    dispose();
    expect(innerCalls).toBe(1);
    expect((outer as Error[]).map((e) => e.message)).toEqual(['wrapped: child cleanup']);
  });

  test('a child cleanup error without a handler in the child still reaches the disposing ancestor', () => {
    const dispose = createRoot((d) => {
      createRoot(() => {
        onCleanup(() => {
          throw new Error('unhandled child');
        });
      });
      return d;
    });
    expect(() => dispose()).toThrow('unhandled child');
  });
});

describe('engine state after a stack overflow', () => {
  /** A memo chain `depth` long over a fresh signal, never read yet. */
  function memoChain(depth: number): Accessor<number> {
    const [source] = signal(0);
    let chain: Accessor<number> = source;
    for (let i = 0; i < depth; i++) {
      const previous = chain;
      chain = memo(() => previous() + 1);
    }
    return chain;
  }

  /** Call `fn` from `frames` stack frames deeper, so the overflow lands at a different point in the engine. */
  function atDepth<T>(frames: number, fn: () => T): T {
    return frames === 0 ? fn() : atDepth(frames - 1, fn);
  }

  test('after a stack overflow inside the engine, a new signal and effect still work', () => {
    // Where exactly the RangeError is raised depends on how much stack is left, so try
    // the first read of a 20,000-deep chain from several starting depths.
    for (let frames = 0; frames < 24; frames++) {
      const chain = memoChain(20000);
      let overflow: unknown = null;
      atDepth(frames, () => {
        try {
          chain();
        } catch (err) {
          overflow = err;
        }
      });
      expect(overflow).toBeInstanceOf(RangeError);
      expect(getOwner()).toBeNull();
      const [probe, setProbe] = signal(0);
      const runs: number[] = [];
      const disposeProbe = effect(() => {
        runs.push(probe());
      });
      setProbe(1);
      disposeProbe();
      expect({ frames, runs }).toEqual({ frames, runs: [0, 1] });
    }

    const [a, setA] = signal(1);
    const seen: string[] = [];
    const disposeEffect = effect(() => {
      seen.push(`effect ${a()}`);
    });
    const disposeRender = renderEffect(() => {
      seen.push(`render ${a()}`);
    });
    const double = memo(() => a() * 2);
    setA(2);
    batch(() => setA(3));
    expect(seen).toEqual(['effect 1', 'render 1', 'render 2', 'effect 2', 'render 3', 'effect 3']);
    expect(double()).toBe(6);
    disposeEffect();
    disposeRender();
  });

  test('a stack overflow inside an effect leaves the engine usable, too', () => {
    const chain = memoChain(20000);
    const errors: unknown[] = [];
    createRoot(() => {
      catchError(
        () =>
          effect(() => {
            chain();
          }),
        (err) => errors.push(err),
      );
    });
    expect(errors[0]).toBeInstanceOf(RangeError);
    const [a, setA] = signal(1);
    const seen: number[] = [];
    effect(() => {
      seen.push(a());
    });
    setA(2);
    expect(seen).toEqual([1, 2]);
  });
});

describe('props consider own properties only', () => {
  test('mergeProps and splitProps consider own properties only, and splitProps keeps an inherited requested key out of rest and picked consistently', () => {
    const proto = { color: 'inherited', size: 'inherited' };
    const withProto = Object.assign(Object.create(proto) as { color?: string; size?: string; id?: string }, {
      id: 'x',
    });

    // mergeProps: an inherited value never shadows an own value of an earlier source.
    const merged = mergeProps({ color: 'blue' }, withProto);
    expect(Object.keys(merged).sort()).toEqual(['color', 'id']);
    expect(merged.color).toBe('blue');
    expect(merged.id).toBe('x');
    expect('size' in merged).toBe(false);

    // splitProps: an inherited requested key is in neither picked nor rest.
    const [picked, rest] = splitProps(withProto, ['color', 'id']);
    expect(Reflect.ownKeys(picked)).toEqual(['id']);
    expect(Reflect.ownKeys(rest)).toEqual([]);
    expect('color' in picked).toBe(false);
    expect('color' in rest).toBe(false);

    // A non-enumerable own key is treated like rest treats it: neither side takes it.
    const hidden = Object.defineProperty({ a: 1 } as { a: number; b?: number }, 'b', {
      value: 2,
      enumerable: false,
    });
    const [pickedHidden, restHidden] = splitProps(hidden, ['b']);
    expect(Reflect.ownKeys(pickedHidden)).toEqual([]);
    expect(Reflect.ownKeys(restHidden)).toEqual(['a']);
  });

  test('mergeProps still reacts when a key appears on a later store source', () => {
    const [state, setState] = store<{ a?: number; b: number }>({ b: 2 });
    const merged = mergeProps({ a: 1 }, state);
    const seen: number[] = [];
    const dispose = createRoot((d) => {
      effect(() => {
        seen.push(merged.a);
      });
      return d;
    });
    setState('a', 5);
    expect(seen).toEqual([1, 5]);
    dispose();
  });
});
