// Its own file, so it runs in a fresh module graph: where a RangeError lands depends on
// how much of the engine is still interpreted, and the first overflow is the one that
// used to leave memos marked as running.
import { expect, test } from 'vitest';
import { memo, signal } from '../../src/reactive/signal.js';
import type { Accessor } from '../../src/reactive/types.js';

/** Call `fn` from `frames` stack frames deeper, so the overflow lands at a different point in the engine. */
function atDepth<T>(frames: number, fn: () => T): T {
  return frames === 0 ? fn() : atDepth(frames - 1, fn);
}

test('after a stack overflow, no memo of the overflowed chain is left reporting a cycle', () => {
  for (let frames = 0; frames < 8; frames++) {
    const [source] = signal(0);
    const memos: Accessor<number>[] = [];
    let chain: Accessor<number> = source;
    for (let i = 0; i < 20000; i++) {
      const previous = chain;
      chain = memo(() => previous() + 1);
      memos.push(chain);
    }
    const top = chain;
    expect(() => atDepth(frames, top)).toThrow(RangeError);
    // Read bottom up, so each read recurses one level: only a memo stuck as running throws.
    const cycles: number[] = [];
    for (let i = 0; i < memos.length; i++) {
      try {
        memos[i]!();
      } catch (err) {
        if (/Cycle detected/.test((err as Error).message)) cycles.push(i);
      }
    }
    expect({ frames, cycles: cycles.length }).toEqual({ frames, cycles: 0 });
  }
});
