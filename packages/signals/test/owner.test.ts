import { describe, expect, test } from 'vitest';
import {
  catchError,
  createContext,
  createRoot,
  getOwner,
  onCleanup,
  onMount,
  runWithOwner,
  useContext,
} from '../src/owner.js';
import { nextUniqueId } from '../src/core/ownership.js';
import type { OwnerNode } from '../src/core/types.js';
import { mapArray } from '../src/arrays.js';
import { effect, memo, renderEffect, signal } from '../src/signal.js';
import type { Owner } from '../src/types.js';

describe('ownership and disposal', () => {
  test('cleanups run in reverse registration order on dispose', () => {
    const log: number[] = [];
    const dispose = createRoot((d) => {
      onCleanup(() => log.push(1));
      onCleanup(() => log.push(2));
      onCleanup(() => log.push(3));
      return d;
    });
    dispose();
    expect(log).toEqual([3, 2, 1]);
  });

  test('disposing a root disposes nested roots and their cleanups', () => {
    const log: string[] = [];
    const dispose = createRoot((d) => {
      onCleanup(() => log.push('outer'));
      createRoot(() => {
        onCleanup(() => log.push('inner'));
      });
      return d;
    });
    dispose();
    expect(log).toEqual(['inner', 'outer']);
  });

  test('createRoot gives dispose that is idempotent', () => {
    let count = 0;
    const dispose = createRoot((d) => {
      onCleanup(() => count++);
      return d;
    });
    dispose();
    dispose();
    expect(count).toBe(1);
  });

  test('onCleanup outside any owner is a no-op', () => {
    expect(() => onCleanup(() => {})).not.toThrow();
  });

  test('getOwner is null at top level and the root inside createRoot', () => {
    expect(getOwner()).toBeNull();
    createRoot(() => {
      expect(getOwner()).not.toBeNull();
      expect(getOwner()?.parent).toBeNull();
    });
    expect(getOwner()).toBeNull();
  });

  test('runWithOwner runs fn with that owner as current and restores the previous', () => {
    let captured: ReturnType<typeof getOwner> = null;
    createRoot(() => {
      captured = getOwner();
    });
    expect(getOwner()).toBeNull();
    const seen = runWithOwner(captured, () => getOwner());
    expect(seen).toBe(captured);
    expect(getOwner()).toBeNull();
    createRoot(() => {
      const before = getOwner();
      runWithOwner(null, () => expect(getOwner()).toBeNull());
      expect(getOwner()).toBe(before);
    });
  });
});

describe('disposal with throwing cleanups', () => {
  test('a throwing cleanup does not stop the others; the error reaches catchError', () => {
    const log: string[] = [];
    const errors: unknown[] = [];
    catchError(
      () => {
        const dispose = createRoot((d) => {
          onCleanup(() => {
            log.push('a');
          });
          onCleanup(() => {
            throw new Error('mid');
          });
          onCleanup(() => {
            log.push('c');
          });
          return d;
        });
        dispose();
      },
      (e) => {
        errors.push(e);
      },
    );
    expect(log).toEqual(['c', 'a']);
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).message).toBe('mid');
  });

  test('an unhandled cleanup error is thrown after the rest ran', () => {
    const log: string[] = [];
    const dispose = createRoot((d) => {
      onCleanup(() => {
        log.push('a');
      });
      onCleanup(() => {
        throw new Error('mid');
      });
      onCleanup(() => {
        log.push('c');
      });
      return d;
    });
    expect(() => dispose()).toThrow('mid');
    expect(log).toEqual(['c', 'a']);
  });

  test("a child root whose cleanup throws does not stop siblings or the parent's cleanups", () => {
    const log: string[] = [];
    const dispose = createRoot((d) => {
      onCleanup(() => {
        log.push('parent');
      });
      createRoot(() => {
        onCleanup(() => {
          log.push('first');
        });
      });
      createRoot(() => {
        onCleanup(() => {
          throw new Error('child');
        });
      });
      createRoot(() => {
        onCleanup(() => {
          log.push('third');
        });
      });
      return d;
    });
    expect(() => dispose()).toThrow('child');
    expect(log).toEqual(['first', 'third', 'parent']);
  });

  test('after a throwing dispose the node is detached from its parent', () => {
    createRoot(() => {
      const parentNode = getOwner() as OwnerNode;
      let disposeChild = (): void => {};
      createRoot((d) => {
        disposeChild = d;
        onCleanup(() => {
          throw new Error('x');
        });
      });
      expect(parentNode.children.size).toBe(1);
      expect(() => disposeChild()).toThrow('x');
      expect(parentNode.children.size).toBe(0);
    });
  });
});

describe('child bookkeeping', () => {
  test('a child cleanup that disposes a later sibling during the parent dispose: every cleanup runs once', () => {
    const log: string[] = [];
    let parentNode: OwnerNode | null = null;
    const dispose = createRoot((d) => {
      parentNode = getOwner() as OwnerNode;
      let disposeThird = (): void => {};
      createRoot(() => {
        onCleanup(() => {
          log.push('first');
          disposeThird();
        });
      });
      createRoot(() => {
        onCleanup(() => log.push('second'));
      });
      createRoot((d3) => {
        disposeThird = d3;
        onCleanup(() => log.push('third'));
      });
      return d;
    });
    expect(parentNode!.children.size).toBe(3);
    dispose();
    expect(log).toEqual(['first', 'third', 'second']);
    expect(parentNode!.children.size).toBe(0);
  });

  test('children disposed directly leave the count; the rest are still disposed with the parent', () => {
    const log: string[] = [];
    let parentNode: OwnerNode | null = null;
    const disposers: (() => void)[] = [];
    const dispose = createRoot((d) => {
      parentNode = getOwner() as OwnerNode;
      for (const name of ['a', 'b', 'c']) {
        createRoot((dc) => {
          disposers.push(dc);
          onCleanup(() => log.push(name));
        });
      }
      return d;
    });
    disposers[1]!();
    expect(parentNode!.children.size).toBe(2);
    disposers[0]!();
    expect(parentNode!.children.size).toBe(1);
    dispose();
    expect(log).toEqual(['b', 'a', 'c']);
    expect(parentNode!.children.size).toBe(0);
  });
});

describe('onMount', () => {
  test("onMount runs after createRoot's fn returns, not during", () => {
    const log: string[] = [];
    createRoot(() => {
      onMount(() => {
        log.push('mount');
      });
      log.push('body');
    });
    expect(log).toEqual(['body', 'mount']);
  });

  test('onMount runs at the end of the outermost root', () => {
    const log: string[] = [];
    createRoot(() => {
      onMount(() => {
        log.push('outer');
      });
      createRoot(() => {
        onMount(() => {
          log.push('inner');
        });
        log.push('inner body');
      });
      log.push('outer body');
    });
    expect(log).toEqual(['inner body', 'outer body', 'outer', 'inner']);
  });

  test("onMount's returned function runs as cleanup", () => {
    const log: string[] = [];
    const dispose = createRoot((d) => {
      onMount(() => () => log.push('cleanup'));
      return d;
    });
    expect(log).toEqual([]);
    dispose();
    expect(log).toEqual(['cleanup']);
  });

  test('a cleanup returned by onMount after the callback disposed its own owner runs at once', () => {
    const log: string[] = [];
    createRoot((dispose) => {
      onMount(() => {
        dispose();
        log.push('mount');
        return () => log.push('cleanup');
      });
    });
    expect(log).toEqual(['mount', 'cleanup']);
  });

  test('work scheduled in a root that is disposed earlier in the same flush does not run', () => {
    const log: string[] = [];
    createRoot(() => {
      let disposeSecond = (): void => {};
      createRoot(() => {
        onMount(() => {
          log.push('first');
          disposeSecond();
        });
      });
      createRoot((d) => {
        disposeSecond = d;
        onMount(() => {
          log.push('second');
        });
      });
    });
    expect(log).toEqual(['first']);
  });
});

describe('catchError', () => {
  test('handler receives an error thrown inside, and nested handlers: the nearest wins', () => {
    const log: string[] = [];
    const result = catchError(
      () =>
        catchError(
          () => {
            throw new Error('boom');
          },
          (e) => {
            log.push(`inner:${(e as Error).message}`);
          },
        ),
      () => {
        log.push('outer');
      },
    );
    expect(result).toBeUndefined();
    expect(log).toEqual(['inner:boom']);
  });

  test('returns the value of fn when nothing throws', () => {
    expect(
      catchError(
        () => 42,
        () => {},
      ),
    ).toBe(42);
  });

  test('a handler that rethrows reaches the next outer handler', () => {
    const log: string[] = [];
    catchError(
      () =>
        catchError(
          () => {
            throw new Error('first');
          },
          (e) => {
            log.push('inner');
            throw e;
          },
        ),
      (e) => {
        log.push(`outer:${(e as Error).message}`);
      },
    );
    expect(log).toEqual(['inner', 'outer:first']);
  });

  test('an error with no handler is rethrown', () => {
    expect(() =>
      catchError(
        () => {
          throw new Error('x');
        },
        (e) => {
          throw e;
        },
      ),
    ).toThrow('x');
  });
});

describe('context', () => {
  test('useContext returns the default outside a provider', () => {
    const ctx = createContext('default');
    expect(useContext(ctx)).toBe('default');
    createRoot(() => expect(useContext(ctx)).toBe('default'));
  });

  test('Provider makes its value visible to descendants and not to siblings', () => {
    const ctx = createContext('default');
    createRoot(() => {
      let inside = '';
      let nested = '';
      ctx.Provider({
        value: 'provided',
        get children() {
          inside = useContext(ctx);
          createRoot(() => {
            nested = useContext(ctx);
          });
          return null;
        },
      });
      expect(inside).toBe('provided');
      expect(nested).toBe('provided');
      expect(useContext(ctx)).toBe('default');
    });
  });

  test('Provider reads props.children lazily inside its own owner (children getter that calls useContext sees the provided value)', () => {
    const ctx = createContext(0);
    let reads = 0;
    createRoot(() => {
      const outer = getOwner();
      const result = ctx.Provider({
        value: 7,
        get children() {
          reads++;
          expect(getOwner()).not.toBe(outer);
          return useContext(ctx);
        },
      });
      expect(result).toBe(7);
    });
    expect(reads).toBe(1);
  });

  test('Provider does not call a function child until it is read', () => {
    const ctx = createContext(0);
    let called = false;
    const child = () => {
      called = true;
    };
    createRoot(() => {
      const result = ctx.Provider({ value: 1, children: child }) as () => void;
      expect(typeof result).toBe('function');
      expect(called).toBe(false);
      result();
      expect(called).toBe(true);
    });
  });

  test('a function child still sees the provided value when it runs later, outside the Provider', () => {
    const ctx = createContext('default');
    createRoot(() => {
      const child = ctx.Provider({ value: 'provided', children: () => useContext(ctx) }) as () => string;
      expect(child()).toBe('provided');
    });
  });

  test('so does every function in an array of children, at any depth', () => {
    const ctx = createContext('default');
    createRoot(() => {
      const read = () => useContext(ctx);
      const children = ctx.Provider({ value: 'provided', children: [read, 'text', [read, () => read]] }) as unknown[];
      const [first, text, nested] = children as [() => string, string, [() => string, () => () => string]];
      expect(first()).toBe('provided');
      expect(text).toBe('text');
      expect(nested[0]()).toBe('provided');
      expect(nested[1]()()).toBe('provided');
    });
  });

  test('a function child stays reactive, and what it creates is disposed on each run', () => {
    const ctx = createContext('default');
    const [flag, setFlag] = signal(1);
    const cleaned: number[] = [];
    let seen = '';
    const dispose = createRoot((dispose) => {
      const read = ctx.Provider({
        value: 'provided',
        children: () => {
          const value = flag();
          onCleanup(() => cleaned.push(value));
          return `${useContext(ctx)}${value}`;
        },
      }) as () => string;
      renderEffect(() => {
        seen = read();
      });
      return dispose;
    });
    expect(seen).toBe('provided1');
    setFlag(2);
    expect(seen).toBe('provided2');
    setFlag(3);
    expect(seen).toBe('provided3');
    expect(cleaned).toEqual([1, 2]);
    dispose();
    expect(cleaned).toEqual([1, 2, 3]);
  });

  test('a function that takes arguments is not an accessor, and is left alone', () => {
    const ctx = createContext(0);
    const child = (n: number) => n;
    expect(ctx.Provider({ value: 1, children: child })).toBe(child);
  });
});

describe('nextUniqueId', () => {
  test('two roots with the same prefix give the same sequence; a different prefix differs', () => {
    const run = (prefix?: string): string[] =>
      createRoot(
        () => {
          const owner = getOwner() as OwnerNode;
          return [nextUniqueId(owner), nextUniqueId(owner)];
        },
        prefix === undefined ? undefined : { prefix },
      );
    expect(run('a-')).toEqual(run('a-'));
    expect(run('a-')).not.toEqual(run('b-'));
    expect(run()).toEqual(['bs-0', 'bs-1']);
  });
});

describe('a disposed owner', () => {
  /** An owner whose root has already been disposed (as after an `await` in a gone component). */
  function disposedOwner(): Owner {
    let owner: Owner | null = null;
    createRoot((dispose) => {
      owner = getOwner();
      dispose();
    });
    return owner!;
  }

  test('an effect or renderEffect created under it never runs and holds nothing', () => {
    const [s, setS] = signal(0);
    const owner = disposedOwner();
    const runs: string[] = [];
    let cleanups = 0;
    const disposers = runWithOwner(owner, () => [
      effect(() => {
        runs.push(`effect ${s()}`);
        onCleanup(() => cleanups++);
      }),
      renderEffect(() => {
        runs.push(`render ${s()}`);
      }),
    ]);
    setS(1);
    setS(2);
    expect(runs).toEqual([]);
    expect(cleanups).toBe(0);
    for (const dispose of disposers) dispose();
  });

  test('a memo created under it is computed once, when first read, and never re-runs', () => {
    const [s, setS] = signal(1);
    const owner = disposedOwner();
    let runs = 0;
    const m = runWithOwner(owner, () =>
      memo(() => {
        runs++;
        return s() * 10;
      }),
    );
    expect(runs).toBe(0);
    setS(2);
    expect(m()).toBe(20);
    setS(3);
    expect(m()).toBe(20);
    expect(runs).toBe(1);
    // A live effect reading it does not re-run either: the memo never changes.
    const seen: number[] = [];
    const stop = effect(() => {
      seen.push(m());
    });
    setS(4);
    expect(seen).toEqual([20]);
    stop();
  });

  test('createRoot under it still runs fn, but nothing created inside stays live', () => {
    const [s, setS] = signal(0);
    const owner = disposedOwner();
    const log: string[] = [];
    const result = runWithOwner(owner, () =>
      createRoot((dispose) => {
        effect(() => {
          log.push(`effect ${s()}`);
        });
        renderEffect(() => {
          log.push(`render ${s()}`);
        });
        onMount(() => {
          log.push('mount');
        });
        const rows = mapArray(
          () => [s()],
          (x) => {
            renderEffect(() => {
              log.push(`row ${x}`);
            });
            return x;
          },
        );
        log.push('body');
        return { dispose, rows };
      }),
    );
    expect(log).toEqual(['body']);
    setS(1);
    expect(log).toEqual(['body']);
    expect(result.rows()).toEqual([1]);
    setS(2);
    expect(result.rows()).toEqual([1]);
    expect(log).toEqual(['body']);
    result.dispose();
  });

  test('an effect created by an effect run that disposed its own root does not run', () => {
    const [s, setS] = signal(0);
    const log: string[] = [];
    createRoot((dispose) => {
      effect(() => {
        if (s() === 1) {
          dispose();
          effect(() => {
            log.push(`orphan ${s()}`);
          });
        }
      });
    });
    setS(1);
    setS(2);
    expect(log).toEqual([]);
  });

  test('catchError inside a root under it still handles errors thrown in its scope', () => {
    const owner = disposedOwner();
    const errors: string[] = [];
    const value = runWithOwner(owner, () =>
      createRoot(() =>
        catchError(
          () => {
            throw new Error('inner');
          },
          (err) => errors.push((err as Error).message),
        ),
      ),
    );
    expect(value).toBeUndefined();
    expect(errors).toEqual(['inner']);
  });
});
