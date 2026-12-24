import { disposeNode } from './core/ownership.js';
import {
  createComputationNode,
  createMemoNode,
  createSourceNode,
  readSource,
  runUpdates,
  untrack as untrackNode,
  writeSource,
} from './core/runtime.js';
import { serverRendering } from './server.js';
import type { Accessor, Signal } from './types.js';

export interface SignalOptions<T> {
  /** `false` notifies on every write; defaults to `Object.is`. */
  equals?: false | ((prev: T, next: T) => boolean);
  /** Debug name (used by dev tooling). */
  name?: string;
}

/** A reactive value. The setter treats a function argument as an updater: store a function with `set(() => fn)`. */
export function signal<T>(value: T, options?: SignalOptions<T>): Signal<T> {
  const node = createSourceNode(value, options?.equals ?? Object.is);
  return [() => readSource(node), (next) => writeSource(node, next)];
}

/** A lazy derived value: computed on first read, recomputed only when read after a dependency changed. */
export function memo<T>(fn: () => T, options?: SignalOptions<T>): Accessor<T> {
  const node = createMemoNode(serverRendering?.(fn) ?? fn, options?.equals ?? Object.is);
  return () => readSource(node);
}

/** A user effect: runs after the outermost root or batch (immediately at top level) and again after its dependencies change. Returns dispose. */
export function effect(fn: () => void): () => void {
  if (serverRendering) return () => {};
  const node = createComputationNode(fn, false);
  return () => disposeNode(node);
}

/** An effect that runs immediately and, on updates, before user effects. Returns dispose. */
export function renderEffect(fn: () => void): () => void {
  const node = createComputationNode(fn, true);
  return () => disposeNode(node);
}

/** Run `fn`, deferring effects until the outermost batch ends; returns fn's value. */
export function batch<T>(fn: () => T): T {
  return runUpdates(fn);
}

/** Run `fn` without subscribing the current computation to what it reads. */
export function untrack<T>(fn: () => T): T {
  return untrackNode(fn);
}
