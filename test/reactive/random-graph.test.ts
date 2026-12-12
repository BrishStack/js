import { describe, expect, test } from 'vitest';
import { createRoot } from '../../src/reactive/owner.js';
import { batch, effect, memo, renderEffect, signal, untrack } from '../../src/reactive/signal.js';
import type { Accessor, Setter } from '../../src/reactive/types.js';

/** mulberry32: a small seeded PRNG, so every failure reproduces from its seed. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface GraphNode {
  read: Accessor<number>;
  /** The value the node should have for the current signal values, computed without the engine. */
  pure: () => number;
}

interface Watcher {
  deps: GraphNode[];
  seen: number;
}

/**
 * Random graphs of signals, memos (some of them writing a signal they read, directly
 * or one memo removed, and some with dynamic dependencies) and render/user effects,
 * driven by random writes, batches, direct memo reads and aborted flushes. After every
 * step each effect must have seen the current value of what it reads. An aborted flush
 * drops the effects it had queued, so after one every signal is written once more (to a
 * new value) and then every effect must have caught up. This pins the engine invariant
 * that no stale memo sits under an idle observer: otherwise later writes stop at that
 * memo and the effect silently freezes.
 */
function runScenario(seed: number, steps: number): void {
  const random = prng(seed);
  const int = (n: number): number => Math.floor(random() * n);
  const pick = <T,>(list: readonly T[]): T => list[int(list.length)]!;

  const signals: { node: GraphNode; set: Setter<number> }[] = [];
  const nodes: GraphNode[] = [];
  const memos: GraphNode[] = [];
  const watchers: Watcher[] = [];
  let aborts = 0;

  const signalCount = 3 + int(4);
  for (let i = 0; i < signalCount; i++) {
    const [read, set] = signal(int(30));
    const node: GraphNode = { read, pure: () => untrack(read) };
    signals.push({ node, set });
    nodes.push(node);
  }
  const addMemo = (node: GraphNode): GraphNode => {
    nodes.push(node);
    memos.push(node);
    return node;
  };

  createRoot(() => {
    const memoCount = 6 + int(10);
    for (let i = 0; i < memoCount; i++) {
      const kind = int(10);
      if (kind < 4) {
        // Sum of one to three earlier nodes.
        const deps = Array.from({ length: 1 + int(3) }, () => pick(nodes));
        addMemo({
          read: memo(() => deps.reduce((sum, dep) => sum + dep.read(), 0) % 1000),
          pure: () => deps.reduce((sum, dep) => sum + dep.pure(), 0) % 1000,
        });
      } else if (kind < 6) {
        // Dynamic dependencies.
        const [a, b, c] = [pick(nodes), pick(nodes), pick(nodes)];
        addMemo({
          read: memo(() => (a.read() % 2 === 0 ? b.read() : c.read())),
          pure: () => (a.pure() % 2 === 0 ? b.pure() : c.pure()),
        });
      } else if (kind < 8) {
        // Clamps a signal it read by writing it (settles in two runs).
        const target = pick(signals);
        const limit = 5 + int(20);
        addMemo({
          read: memo(() => {
            const v = target.node.read();
            if (v > limit) target.set(limit);
            return Math.min(v, limit);
          }),
          pure: () => Math.min(target.node.pure(), limit),
        });
      } else {
        // Clamps the signal behind a memo it read (one level removed).
        const target = pick(signals);
        const limit = 5 + int(20);
        const inner = addMemo({ read: memo(() => target.node.read()), pure: () => target.node.pure() });
        addMemo({
          read: memo(() => {
            const v = inner.read();
            if (v > limit) target.set(limit);
            return Math.min(v, limit);
          }),
          pure: () => Math.min(inner.pure(), limit),
        });
      }
    }
    const effectCount = 4 + int(6);
    for (let i = 0; i < effectCount; i++) {
      const watcher: Watcher = {
        deps: Array.from({ length: 1 + int(3) }, () => pick(i % 2 === 0 ? memos : nodes)),
        seen: NaN,
      };
      watchers.push(watcher);
      (int(2) === 0 ? effect : renderEffect)(() => {
        watcher.seen = watcher.deps.reduce((sum, dep) => sum + dep.read(), 0);
      });
    }
  });

  const expected = (watcher: Watcher): number => watcher.deps.reduce((sum, dep) => sum + dep.pure(), 0);
  const check = (step: number, op: string): void => {
    for (let i = 0; i < watchers.length; i++) {
      const watcher = watchers[i]!;
      expect(watcher.seen, `seed ${seed}, step ${step} (${op}), effect ${i}`).toBe(expected(watcher));
    }
  };
  check(-1, 'setup');

  for (let step = 0; step < steps; step++) {
    const op = int(100);
    if (op < 55) {
      pick(signals).set(int(30));
      check(step, 'write');
    } else if (op < 75) {
      batch(() => {
        for (let k = 1 + int(3); k > 0; k--) pick(signals).set(int(30));
      });
      check(step, 'batch');
    } else if (op < 95) {
      // A read may run clamps whose writes then flush effects (and other clamps), so the
      // value read first can be older than the settled one; a second read must be current.
      const node = pick(memos);
      node.read();
      check(step, 'read');
      expect(node.read(), `seed ${seed}, step ${step}: direct memo read`).toBe(node.pure());
    } else if (aborts < 2) {
      aborts++;
      const [count, setCount] = signal(0);
      const target = pick(signals);
      let dispose = (): void => {};
      expect(() =>
        createRoot((disposeRoot) => {
          dispose = disposeRoot;
          effect(() => {
            // Each round writes a signal the graph reads, then re-queues itself.
            target.set(count() % 30);
            setCount(count() + 1);
          });
        }),
      ).toThrow(/Maximum update depth exceeded/);
      dispose();
      // The dropped effects may be behind; one more write to each signal must reach them.
      for (const { node, set } of signals) set((node.pure() + 1 + int(29)) % 30);
      check(step, 'writes after an abort');
    }
  }
}

describe('randomised graphs', () => {
  test('after any step, every effect has seen the current value of what it reads (100 seeds)', () => {
    // Seeds 1 to 5000 were run locally while fixing the engine; 100 keep CI fast (about 1 s).
    for (let seed = 1; seed <= 100; seed++) runScenario(seed, 150);
  }, 60_000);
});
