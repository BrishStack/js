import type { Owner } from '../types.js';

/** A node's live child owners. Only the count is engine-neutral; the engine owns the container. */
export interface ChildOwners {
  readonly size: number;
}

/** An ownership scope. Every engine stores owners with these fields; `owner.ts` reads them directly. */
export interface OwnerNode extends Owner {
  parent: OwnerNode | null;
  /** Null until the first cleanup is registered. */
  cleanups: (() => void)[] | null;
  children: ChildOwners;
  disposed: boolean;
  contexts: Map<symbol, unknown> | null;
  errorHandler: ((err: unknown) => void) | null;
  /** Set only on roots: the unique-id prefix and counter. */
  root: { prefix: string; counter: number } | null;
}

declare const sourceBrand: unique symbol;

/** Opaque handle to a readable reactive value (a signal or a memo); each engine defines its shape. */
export interface SourceNode<T> {
  readonly [sourceBrand]?: (value: T) => T;
}

/** `false` notifies on every write; otherwise writes equal to the current value are dropped. */
export type EqualsFn<T> = false | ((prev: T, next: T) => boolean);

/**
 * The internal seam every reactive engine implements. `owner.ts`, `signal.ts`
 * and the rest of the library import these names from `graph.ts`, which
 * re-exports exactly one engine.
 */
export interface EngineApi {
  getOwnerNode(): OwnerNode | null;
  setOwnerNode(node: OwnerNode | null): void;
  /** A child owner of `parent`; created already disposed when `parent` is disposed. */
  createOwnerNode(parent: OwnerNode | null): OwnerNode;
  /** Dispose children, then run cleanups last-to-first; keeps the node attached. */
  cleanNode(node: OwnerNode): void;
  /** Permanently dispose a node (unsubscribing it if it is a computation) and detach it. Idempotent. */
  disposeNode(node: OwnerNode): void;
  /** Invoke the nearest handler; false when none handled it. */
  dispatchError(node: OwnerNode | null, err: unknown): boolean;
  /** Run `fn` untracked in a new root owned by the current owner (created disposed under a disposed owner); queued effects flush after the outermost root/batch. */
  runRoot<T>(fn: (dispose: () => void) => T, prefix: string | undefined): T;
  /** Queue `fn` with user effects for the end of the outermost root/batch, or run it now when none is active. */
  queueMount(node: OwnerNode | null, fn: () => void | (() => void)): void;
  /** `prefix + counter` from the nearest root (module fallback when there is none). */
  nextUniqueId(node: OwnerNode | null): string;
  /** A writable source holding `value` (a signal). */
  createSourceNode<T>(value: T, equals: EqualsFn<T>): SourceNode<T>;
  /** A lazy derived source owned by the current owner: computed on first read, recomputed when read while stale. Under a disposed owner it is computed once, untracked. */
  createMemoNode<T>(fn: () => T, equals: EqualsFn<T>): SourceNode<T>;
  /** Current value; subscribes the running computation; brings a stale memo up to date first. */
  readSource<T>(node: SourceNode<T>): T;
  /** Write a signal node (a function argument is an updater); notifies observers and flushes unless held. Returns the stored value. */
  writeSource<T>(node: SourceNode<T>, next: T | ((prev: T) => T)): T;
  /** An effect owned by the current owner: a render effect runs now, a user effect at the end of the outermost root/batch (now if none). Under a disposed owner it never runs. */
  createComputationNode(fn: () => void, render: boolean): OwnerNode;
  /** Run `fn` holding the scheduler; queued effects flush after the outermost root/batch. */
  runUpdates<T>(fn: () => T): T;
  /** Run `fn` without subscribing the running computation to what it reads. */
  untrack<T>(fn: () => T): T;
  /** True while a live computation is running and subscribes to what it reads (false inside `untrack`). */
  isTracking(): boolean;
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
  'createSourceNode',
  'createMemoNode',
  'readSource',
  'writeSource',
  'createComputationNode',
  'runUpdates',
  'untrack',
  'isTracking',
] as const satisfies readonly (keyof EngineApi)[];
