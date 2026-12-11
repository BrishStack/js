import type { OwnerNode } from './array.js';

/**
 * The internal seam every reactive engine implements. `owner.ts` and the rest
 * of the library import these names from `graph.ts`, which re-exports exactly
 * one engine. Task 3 extends this with the source/computation primitives.
 */
export interface EngineApi {
  getOwnerNode(): OwnerNode | null;
  setOwnerNode(node: OwnerNode | null): void;
  createOwnerNode(parent: OwnerNode | null): OwnerNode;
  /** Dispose children, then run cleanups last-to-first; keeps the node attached. */
  cleanNode(node: OwnerNode): void;
  /** Permanently dispose a node and detach it from its parent. Idempotent. */
  disposeNode(node: OwnerNode): void;
  /** Invoke the nearest handler; false when none handled it. */
  dispatchError(node: OwnerNode | null, err: unknown): boolean;
  /** Run `fn` in a new root owned by the current owner; flushes the mount queue after the outermost root. */
  runRoot<T>(fn: (dispose: () => void) => T, prefix: string | undefined): T;
  /** Queue `fn` for the end of the outermost root, or run it now when none is active. */
  queueMount(node: OwnerNode | null, fn: () => void | (() => void)): void;
  /** `prefix + counter` from the nearest root (module fallback when there is none). */
  nextUniqueId(node: OwnerNode | null): string;
}

/** Runtime names every engine module must export (types excluded). */
export const ENGINE_API_NAMES = [
  'getOwnerNode',
  'setOwnerNode',
  'createOwnerNode',
  'cleanNode',
  'disposeNode',
  'dispatchError',
  'runRoot',
  'queueMount',
  'nextUniqueId',
] as const satisfies readonly (keyof EngineApi)[];
