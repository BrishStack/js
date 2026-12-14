/**
 * Node shapes of the reactive engine. No state lives here; the flag bits that `flags`
 * holds are defined next to the code that tests them (runtime.ts, ownership.ts).
 * See docs/engine.md for how the modules of `core/` fit together.
 */
import type { Owner as PublicOwner } from '../types.js';

/* ------------------------------------------------------------------------ */
/* Types the rest of the library uses                                       */
/* ------------------------------------------------------------------------ */

/** A node's live child owners. Outside `core/` only the count is read. */
export interface ChildOwners {
  readonly size: number;
}

/** An ownership scope as the rest of the library sees it; `reactive/owner.ts` reads these fields directly. */
export interface OwnerNode extends PublicOwner {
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

/** Opaque handle to a readable reactive value (a signal or a memo). */
export interface SourceNode<T> {
  readonly [sourceBrand]?: (value: T) => T;
}

/** `false` notifies on every write; otherwise writes equal to the current value are dropped. */
export type EqualsFn<T> = false | ((prev: T, next: T) => boolean);

/** The default `createRoot` prefix for `createUniqueId`. */
export const DEFAULT_PREFIX = 'bs-';

/* ------------------------------------------------------------------------ */
/* Engine nodes                                                             */
/* ------------------------------------------------------------------------ */

/** An owner. `flags` carries LISTED, and for computations the kind and state. */
export interface Owner extends OwnerNode {
  parent: Owner | null;
  children: Children;
  flags: number;
  /** Siblings in the parent's child list. */
  prevSibling: Owner | null;
  nextSibling: Owner | null;
}

/** A doubly linked list of child owners (threaded through their sibling fields). */
export interface Children extends ChildOwners {
  size: number;
  first: Owner | null;
  last: Owner | null;
}

/** A signal or (as part of `Computation`) a memo. */
export interface Source extends SourceNode<unknown> {
  flags: number;
  value: unknown;
  equals: EqualsFn<unknown>;
  subsHead: Link | null;
  subsTail: Link | null;
  /** `epoch` of the last computation run that subscribed to this source (de-duplicates repeated reads). */
  stamp: number;
}

/** A memo or an effect. */
export interface Computation extends Owner, Source {
  fn: () => unknown;
  depsHead: Link | null;
  /** While running: the last dependency confirmed by this run (the reuse cursor). Otherwise the list tail. */
  depsTail: Link | null;
  /** Identifies the current run for `Source.stamp`. */
  epoch: number;
}

/** One dependency edge, in both the source's observer list and the observer's dependency list. */
export interface Link {
  source: Source;
  observer: Computation;
  prevSub: Link | null;
  nextSub: Link | null;
  prevDep: Link | null;
  nextDep: Link | null;
  /** The observer's `epoch` when this run last read the source through this link. */
  version: number;
}

export interface MountEntry {
  flags: number;
  node: OwnerNode | null;
  fn: () => void | (() => void);
}

export type QueueEntry = Computation | MountEntry;
export type Failure = { err: unknown };

/** Shared by owners that have never had a child; replaced by a real list on the first child. */
export const NO_CHILDREN: Children = Object.freeze({ size: 0, first: null, last: null }) as Children;
