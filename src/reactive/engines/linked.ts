import type { ChildOwners, EqualsFn, OwnerNode, SourceNode } from './api.js';

/**
 * The linked engine (chosen by benchmark over an array-based design; see
 * docs/decisions/reactive-core-algorithm.md). It uses the three-state
 * push-pull algorithm: a write marks direct observers DIRTY and everything
 * downstream of a memo CHECK; a stale computation re-checks its memo sources
 * in order before deciding to re-run, so no computation sees a mix of old and
 * new values (glitch-free). The graph representation:
 *
 * - Each source→computation edge is one `Link` object that sits in two
 *   doubly linked lists: the source's observers and the computation's
 *   dependencies. A re-run walks its dependency list with a cursor and reuses
 *   links in place while the reads repeat, so only changed dependencies are
 *   touched and steady-state updates allocate nothing.
 * - State and kind live in one `flags` integer.
 * - Marking and the CHECK walk are iterative (explicit stacks), so long memo
 *   chains do not grow the JS stack.
 * - Child owners form an intrusive doubly linked list and cleanups are
 *   allocated on first use, so a computation without children or cleanups
 *   allocates neither and skips owner cleanup when it re-runs.
 * - Every node kind is created by one object literal with a fixed field order.
 */

const DEFAULT_PREFIX = 'bs-';
const MAX_FLUSH_ROUNDS = 10000;
/** Runs in a row of a memo that keeps writing what it read (R25). */
const MAX_MEMO_RUNS = 100;

// Flag bits. The low two bits are the state; CHECK is what alien-signals calls "pending".
const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;
const STATE = 3;
const MEMO = 1 << 2;
const RENDER = 1 << 3;
const USER = 1 << 4;
const COMPUTATION = MEMO | RENDER | USER;
/** The computation's fn is running. Reading a running memo is a cycle. */
const RUNNING = 1 << 5;
const HAS_VALUE = 1 << 6;
/** Marks a queued mount callback (shares the user queue with effects). */
const MOUNT = 1 << 7;
/** The owner is in its parent's current child list. */
const LISTED = 1 << 8;
/**
 * Set by an aborted flush on the effects it dropped and on the stale memos above them:
 * the next mark that reaches such a node passes through it (a memo) or queues it (an
 * effect) instead of stopping there because the node is already stale.
 */
const STALE_SUBS = 1 << 9;

/** An owner. `flags` carries LISTED, and for computations the kind and state. */
interface Owner extends OwnerNode {
  parent: Owner | null;
  children: Children;
  flags: number;
  /** Siblings in the parent's child list. */
  prevSibling: Owner | null;
  nextSibling: Owner | null;
}

/** A doubly linked list of child owners (threaded through their sibling fields). */
interface Children extends ChildOwners {
  size: number;
  first: Owner | null;
  last: Owner | null;
}

/** A signal or (as part of `Computation`) a memo. */
interface Source extends SourceNode<unknown> {
  flags: number;
  value: unknown;
  equals: EqualsFn<unknown>;
  subsHead: Link | null;
  subsTail: Link | null;
  /** `epoch` of the last computation run that subscribed to this source (de-duplicates repeated reads). */
  stamp: number;
}

/** A memo or an effect. */
interface Computation extends Owner, Source {
  fn: () => unknown;
  depsHead: Link | null;
  /** While running: the last dependency confirmed by this run (the reuse cursor). Otherwise the list tail. */
  depsTail: Link | null;
  /** Identifies the current run for `Source.stamp`. */
  epoch: number;
}

/** One dependency edge, in both the source's observer list and the observer's dependency list. */
interface Link {
  source: Source;
  observer: Computation;
  prevSub: Link | null;
  nextSub: Link | null;
  prevDep: Link | null;
  nextDep: Link | null;
  /** The observer's `epoch` when this run last read the source through this link. */
  version: number;
}

interface MountEntry {
  flags: number;
  node: OwnerNode | null;
  fn: () => void | (() => void);
}

type QueueEntry = Computation | MountEntry;
type Failure = { err: unknown };

/** Shared by owners that have never had a child; replaced by a real list on the first child. */
const NO_CHILDREN: Children = Object.freeze({ size: 0, first: null, last: null }) as Children;

let currentOwner: Owner | null = null;
let currentObserver: Computation | null = null;
let epochCounter = 0;
/** Counts writes that marked observers; a CHECK walk uses it to notice writes made during the walk. */
let writeCounter = 0;
/** Open roots, batches and lazy memo pulls; effects wait for the outermost to end. */
let holdDepth = 0;
let flushing = false;
// Each queue has a spare array that it swaps with while draining, so a flush allocates nothing.
let renderQueue: Computation[] = [];
let spareRenderQueue: Computation[] = [];
/** User effects and mount callbacks share one queue so they run in creation order. */
let userQueue: QueueEntry[] = [];
let spareUserQueue: QueueEntry[] = [];
const fallbackRoot = { prefix: DEFAULT_PREFIX, counter: 0 };

// Reused explicit stacks for marking and the CHECK walk.
const markStack: (Link | null)[] = [];
const checkNodes: (Computation | null)[] = [];
const checkLinks: (Link | null)[] = [];
const checkFailures: (Failure | null)[] = [];
const checkWrites: number[] = [];
const checkRewalks: number[] = [];
let checkTop = 0;

/* ------------------------------------------------------------------------ */
/* Ownership                                                                */
/* ------------------------------------------------------------------------ */

export function getOwnerNode(): OwnerNode | null {
  return currentOwner;
}

export function setOwnerNode(node: OwnerNode | null): void {
  currentOwner = node as Owner | null;
}

/** Append `node` to `parent`'s child list. */
function adopt(parent: Owner, node: Owner): void {
  let children = parent.children;
  if (children === NO_CHILDREN) children = parent.children = { size: 0, first: null, last: null };
  const last = children.last;
  node.prevSibling = last;
  if (last !== null) last.nextSibling = node;
  else children.first = node;
  children.last = node;
  children.size++;
  node.flags |= LISTED;
}

/**
 * A new owner. Under a disposed parent it is created disposed: nothing created in it
 * stays live (see `createComputation`). It keeps its parent for handlers and context.
 */
export function createOwnerNode(parent: OwnerNode | null): OwnerNode {
  const disposed = parent !== null && parent.disposed;
  const node: Owner = {
    parent: parent as Owner | null,
    cleanups: null,
    children: NO_CHILDREN,
    disposed,
    contexts: null,
    errorHandler: null,
    root: null,
    flags: 0,
    prevSibling: null,
    nextSibling: null,
  };
  if (parent !== null && !disposed) adopt(parent as Owner, node);
  return node;
}

/** Dispose children, then run cleanups last-to-first; every step runs even if one throws. */
function cleanInner(node: Owner): Failure | null {
  // When several children or cleanups throw, only the first error is surfaced; the rest are dropped by design.
  let failure: Failure | null = null;
  const children = node.children;
  if (children.size > 0) {
    // Take the whole list first: unlisted children leave it untouched when they detach,
    // so the walk stays valid even if a cleanup disposes a sibling. Children created
    // meanwhile go to a fresh list.
    node.children = NO_CHILDREN;
    for (let child = children.first; child !== null; child = child.nextSibling) child.flags &= ~LISTED;
    let child = children.first;
    while (child !== null) {
      const next: Owner | null = child.nextSibling;
      child.prevSibling = null;
      child.nextSibling = null;
      const childFailure = disposeChild(child);
      failure ??= childFailure;
      child = next;
    }
    children.first = null;
    children.last = null;
    children.size = 0;
    if (node.children === NO_CHILDREN) node.children = children;
  }
  const cleanups = node.cleanups;
  if (cleanups !== null) {
    node.cleanups = null;
    for (let i = cleanups.length - 1; i >= 0; i--) {
      try {
        cleanups[i]!();
      } catch (err) {
        failure ??= { err };
      }
    }
  }
  return failure;
}

function detach(node: Owner): void {
  const parent = node.parent;
  if (parent === null) return;
  node.parent = null;
  if ((node.flags & LISTED) === 0) return;
  node.flags &= ~LISTED;
  const children = parent.children;
  const prev = node.prevSibling;
  const next = node.nextSibling;
  if (prev !== null) prev.nextSibling = next;
  else children.first = next;
  if (next !== null) next.prevSibling = prev;
  else children.last = prev;
  children.size--;
  node.prevSibling = null;
  node.nextSibling = null;
}

function disposeChild(node: Owner): Failure | null {
  if (node.disposed) return null;
  node.disposed = true;
  if ((node.flags & COMPUTATION) !== 0) unsubscribeAll(node as Computation);
  try {
    return cleanInner(node);
  } finally {
    detach(node);
  }
}

export function cleanNode(node: OwnerNode): void {
  const failure = cleanInner(node as Owner);
  if (failure && !dispatchError(node, failure.err)) throw failure.err;
}

export function disposeNode(node: OwnerNode): void {
  if (node.disposed) return;
  const owner = node as Owner;
  owner.disposed = true;
  if ((owner.flags & COMPUTATION) !== 0) unsubscribeAll(owner as Computation);
  try {
    const failure = cleanInner(owner);
    if (failure && !dispatchError(owner, failure.err)) throw failure.err;
  } finally {
    detach(owner);
  }
}

export function dispatchError(node: OwnerNode | null, err: unknown): boolean {
  let current = node;
  let thrown = false;
  while (current) {
    const handler = current.errorHandler;
    if (handler) {
      try {
        handler(err);
        return true;
      } catch (next) {
        // A rethrowing handler passes the error on to the next outer handler.
        err = next;
        thrown = true;
      }
    }
    current = current.parent;
  }
  if (thrown) throw err;
  return false;
}

export function runRoot<T>(fn: (dispose: () => void) => T, prefix: string | undefined): T {
  const root = createOwnerNode(currentOwner);
  root.root = { prefix: prefix ?? DEFAULT_PREFIX, counter: 0 };
  const previousOwner = currentOwner;
  const previousObserver = currentObserver;
  currentOwner = root as Owner;
  currentObserver = null;
  holdDepth++;
  let result: T;
  try {
    result = fn(() => disposeNode(root));
  } catch (err) {
    currentOwner = previousOwner;
    currentObserver = previousObserver;
    holdDepth--;
    // Dispose the failed root so its queued effects and mounts are skipped, then flush
    // work queued outside it. The root's error takes precedence over any error from either.
    try {
      disposeNode(root);
    } catch {
      // Dropped: the root's error is the one reported.
    }
    if (holdDepth === 0) {
      try {
        flush();
      } catch {
        // Dropped: the root's error is the one reported.
      }
    }
    throw err;
  }
  currentOwner = previousOwner;
  currentObserver = previousObserver;
  if (--holdDepth === 0) flush();
  return result;
}

export function queueMount(node: OwnerNode | null, fn: () => void | (() => void)): void {
  const entry: MountEntry = { flags: MOUNT, node, fn };
  userQueue.push(entry);
  if (holdDepth === 0) flush();
}

function runMount(entry: MountEntry): void {
  const node = entry.node;
  const previous = currentOwner;
  currentOwner = node as Owner | null;
  try {
    const cleanup = entry.fn();
    if (typeof cleanup === 'function' && node) {
      // The callback may have disposed its owner: then the cleanup is due at once.
      if (node.disposed) cleanup();
      else (node.cleanups ??= []).push(cleanup);
    }
  } catch (err) {
    if (!dispatchError(node, err)) throw err;
  } finally {
    currentOwner = previous;
  }
}

export function nextUniqueId(node: OwnerNode | null): string {
  let current = node;
  while (current && !current.root) current = current.parent;
  const root = current?.root ?? fallbackRoot;
  return root.prefix + root.counter++;
}

/* ------------------------------------------------------------------------ */
/* Sources and computations                                                 */
/* ------------------------------------------------------------------------ */

export function createSourceNode<T>(value: T, equals: EqualsFn<T>): SourceNode<T> {
  const source: Source = {
    flags: 0,
    value,
    equals: equals as EqualsFn<unknown>,
    subsHead: null,
    subsTail: null,
    stamp: 0,
  };
  return source as SourceNode<T>;
}

/**
 * A new computation owned by the current owner. Under a disposed owner (reached with
 * `runWithOwner` after its scope ended, or created by a run that disposed its own scope)
 * it is created disposed: an effect never runs, and a memo is computed once, untracked,
 * when first read (see `readSource`), so nothing is left running without a handle.
 */
function createComputation(fn: () => unknown, kind: number, equals: EqualsFn<unknown>): Computation {
  const parent = currentOwner;
  const disposed = parent !== null && parent.disposed;
  const node: Computation = {
    parent,
    cleanups: null,
    children: NO_CHILDREN,
    disposed,
    contexts: null,
    errorHandler: null,
    root: null,
    flags: kind | DIRTY,
    prevSibling: null,
    nextSibling: null,
    value: undefined,
    equals,
    subsHead: null,
    subsTail: null,
    stamp: 0,
    fn,
    depsHead: null,
    depsTail: null,
    epoch: 0,
  };
  if (parent !== null && !disposed) adopt(parent, node);
  return node;
}

export function createMemoNode<T>(fn: () => T, equals: EqualsFn<T>): SourceNode<T> {
  // Lazy: nothing runs until the first read.
  return createComputation(fn, MEMO, equals as EqualsFn<unknown>) as SourceNode<T>;
}

export function createComputationNode(fn: () => void, render: boolean): OwnerNode {
  const node = createComputation(fn, render ? RENDER : USER, false);
  if (node.disposed) return node;
  if (render) {
    // Hold so writes made by the first run are flushed after it, not inside it.
    holdDepth++;
    try {
      runComputation(node);
    } finally {
      if (--holdDepth === 0) flush();
    }
  } else {
    userQueue.push(node);
    if (holdDepth === 0) flush();
  }
  return node;
}

export function readSource<T>(node: SourceNode<T>): T {
  const source = node as Source;
  if ((source.flags & MEMO) !== 0) {
    const memo = source as Computation;
    if ((memo.flags & RUNNING) !== 0) throw new Error('Cycle detected: a memo read itself while computing');
    // A disposed memo keeps its last value; one that never ran (created disposed, or
    // disposed before its first read) runs once, and being disposed it tracks nothing.
    if ((memo.flags & STATE) !== CLEAN && (!memo.disposed || (memo.flags & HAS_VALUE) === 0)) pull(memo);
  }
  const observer = currentObserver;
  if (observer !== null && !observer.disposed) track(source, observer);
  return source.value as T;
}

/**
 * Bring a stale memo up to date for a read. Effects queued by writes made while it
 * computes run after the read, not in the middle of the memo's fn.
 */
function pull(memo: Computation): void {
  holdDepth++;
  let failure: Failure | null = null;
  try {
    // A DIRTY memo runs directly: one stack frame less per level of a first read down a long chain.
    if ((memo.flags & STATE) === DIRTY) runComputation(memo);
    else updateIfStale(memo);
  } catch (err) {
    failure = { err };
  }
  if (--holdDepth === 0 && !flushing && (renderQueue.length > 0 || userQueue.length > 0)) {
    if (failure === null) flush();
    else {
      try {
        flush();
      } catch {
        // Dropped: the memo's error is the one reported.
      }
    }
  }
  if (failure !== null) {
    // Stay subscribed to a failing memo so the reader re-runs once it recovers.
    const observer = currentObserver;
    if (observer !== null && !observer.disposed) track(memo, observer);
    throw failure.err;
  }
}

export function writeSource<T>(node: SourceNode<T>, next: T | ((prev: T) => T)): T {
  const source = node as Source;
  const value = typeof next === 'function' ? (next as (prev: T) => T)(source.value as T) : next;
  const equals = source.equals;
  if (equals === false || !equals(source.value, value)) {
    source.value = value;
    if (source.subsHead !== null) {
      writeCounter++;
      markObservers(source, DIRTY);
      if (holdDepth === 0) flush();
    }
  }
  return source.value as T;
}

export function runUpdates<T>(fn: () => T): T {
  holdDepth++;
  try {
    return fn();
  } finally {
    if (--holdDepth === 0) flush();
  }
}

export function untrack<T>(fn: () => T): T {
  const previous = currentObserver;
  currentObserver = null;
  try {
    return fn();
  } finally {
    currentObserver = previous;
  }
}

export function isTracking(): boolean {
  return currentObserver !== null && !currentObserver.disposed;
}

/**
 * Subscribe the running `observer` to `source`. Reads that repeat the previous run's
 * order reuse its links in place; a source already read in this run is skipped.
 */
function track(source: Source, observer: Computation): void {
  const prev = observer.depsTail;
  if (prev !== null && prev.source === source) return;
  const epoch = observer.epoch;
  if (source.stamp === epoch) return;
  source.stamp = epoch;
  const next = prev !== null ? prev.nextDep : observer.depsHead;
  if (next !== null && next.source === source) {
    next.version = epoch;
    observer.depsTail = next;
    return;
  }
  // A new dependency: insert it after the cursor (before the not yet confirmed links).
  const tail = source.subsTail;
  const link: Link = {
    source,
    observer,
    prevSub: tail,
    nextSub: null,
    prevDep: prev,
    nextDep: next,
    version: epoch,
  };
  if (tail !== null) tail.nextSub = link;
  else source.subsHead = link;
  source.subsTail = link;
  if (prev !== null) prev.nextDep = link;
  else observer.depsHead = link;
  if (next !== null) next.prevDep = link;
  observer.depsTail = link;
}

/** Remove `link` from its source's observer list. */
function unlinkSub(link: Link): void {
  const source = link.source;
  const prevSub = link.prevSub;
  const nextSub = link.nextSub;
  if (prevSub !== null) prevSub.nextSub = nextSub;
  else source.subsHead = nextSub;
  if (nextSub !== null) nextSub.prevSub = prevSub;
  else source.subsTail = prevSub;
}

/** After a run, drop the dependencies it did not read again (every link after the cursor). */
function trimDeps(node: Computation): void {
  const tail = node.depsTail;
  let link = tail !== null ? tail.nextDep : node.depsHead;
  if (link === null) return;
  if (tail !== null) tail.nextDep = null;
  else node.depsHead = null;
  while (link !== null) {
    const next: Link | null = link.nextDep;
    unlinkSub(link);
    link.nextDep = null;
    link = next;
  }
}

/** Remove `node` from every source it reads. */
function unsubscribeAll(node: Computation): void {
  let link = node.depsHead;
  node.depsHead = null;
  node.depsTail = null;
  while (link !== null) {
    const next: Link | null = link.nextDep;
    unlinkSub(link);
    link.nextDep = null;
    link = next;
  }
}

/**
 * Raise the observers of `source` to `state`; a memo leaving CLEAN marks its own
 * observers CHECK (depth first, in list order), an effect leaving CLEAN is queued.
 */
function markObservers(source: Source, state: number): void {
  const base = markStack.length;
  let link = source.subsHead;
  let level = state;
  for (;;) {
    while (link !== null) {
      const observer = link.observer;
      const flags = observer.flags;
      // A running computation hears only from sources its current run has already read
      // (the rest of its links are from the previous run and may not be read again).
      if ((flags & RUNNING) !== 0 && link.version !== observer.epoch) {
        link = link.nextSub;
        continue;
      }
      link = link.nextSub;
      const current = flags & STATE;
      // A node already stale has had its observers marked, unless it carries STALE_SUBS.
      if (current >= level) {
        if ((flags & STALE_SUBS) === 0) continue;
        observer.flags = flags & ~STALE_SUBS;
      } else {
        observer.flags = (flags & ~(STATE | STALE_SUBS)) | level;
        if (current !== CLEAN && (flags & STALE_SUBS) === 0) continue;
      }
      if ((flags & MEMO) !== 0) {
        if (observer.subsHead !== null) {
          markStack.push(link);
          link = observer.subsHead;
          level = CHECK;
        }
      } else if ((flags & RENDER) !== 0) {
        renderQueue.push(observer);
      } else {
        userQueue.push(observer);
      }
    }
    if (markStack.length === base) return;
    link = markStack.pop()!;
    level = markStack.length === base ? state : CHECK;
  }
}

/**
 * Bring a stale computation up to date. A DIRTY node re-runs. A CHECK node first
 * brings its memo sources up to date, in order, and re-runs only if one of them
 * changed (which marks it DIRTY). The walk over CHECK memos uses an explicit stack.
 * A memo source that fails is the node's error: every other stale memo source is
 * still brought up to date, then the node becomes CLEAN (it stays subscribed, so it
 * retries on the next change) and the error goes to its handler or is thrown.
 */
function updateIfStale(node: Computation): void {
  const state = node.flags & STATE;
  if (state === DIRTY) {
    runComputation(node);
    return;
  }
  if (state === CLEAN) return;
  const base = checkTop;
  let current = node;
  let link = node.depsHead;
  let failure: Failure | null = null;
  // `writeCounter` when the walk of `current` started, and how often its sources were walked again.
  let writes = writeCounter;
  let rewalks = 0;
  try {
    for (;;) {
      let descended = false;
      while (link !== null) {
        const source = link.source;
        link = link.nextDep;
        if ((source.flags & MEMO) === 0) continue;
        const memo = source as Computation;
        const memoState = memo.flags & STATE;
        if (memoState !== CLEAN && !memo.disposed) {
          if (memoState === CHECK) {
            checkNodes[checkTop] = current;
            checkLinks[checkTop] = link;
            checkFailures[checkTop] = failure;
            checkWrites[checkTop] = writes;
            checkRewalks[checkTop] = rewalks;
            checkTop++;
            current = memo;
            link = memo.depsHead;
            failure = null;
            writes = writeCounter;
            rewalks = 0;
            descended = true;
            break;
          }
          try {
            runComputation(memo);
          } catch (err) {
            // Keep going: every other stale memo source must still be brought up to date,
            // or later writes to its sources would find it DIRTY and stop there.
            failure ??= { err };
          }
        }
        // A changed memo marked this node DIRTY; re-running re-reads the rest.
        if (failure === null && (current.flags & STATE) === DIRTY) break;
      }
      if (descended) continue;

      // `current` has been checked: settle it. If a memo run during the walk wrote a
      // signal, a source checked earlier may be stale again (that mark stopped at this
      // CHECK node), so its sources are checked again first; a re-run reads them anyway.
      // Memos that keep writing each other's sources would make this loop forever, so
      // it is bounded; and a node that fails flags its stale sources instead (as an
      // aborted flush does), so the next write still reaches it.
      if (writes !== writeCounter && (failure !== null || (current.flags & STATE) !== DIRTY)) {
        if (failure === null && ++rewalks < MAX_MEMO_RUNS) {
          writes = writeCounter;
          link = current.depsHead;
          continue;
        }
        failure ??= {
          err: new Error(
            `A memo keeps invalidating itself or other memos: their sources were checked ${MAX_MEMO_RUNS} times in a row`,
          ),
        };
        flagStaleSources([current]);
      }
      let threw = false;
      let error: unknown;
      if (failure !== null) {
        current.flags &= ~STATE;
        try {
          if (!dispatchError(current, failure.err)) {
            threw = true;
            error = failure.err;
          }
        } catch (err) {
          threw = true;
          error = err;
        }
      } else if ((current.flags & STATE) === DIRTY) {
        try {
          runComputation(current);
        } catch (err) {
          threw = true;
          error = err;
        }
      } else {
        current.flags &= ~STATE;
      }
      if (checkTop === base) {
        if (threw) throw error;
        return;
      }
      // Resume the node that descended into `current`.
      checkTop--;
      current = checkNodes[checkTop]!;
      link = checkLinks[checkTop]!;
      failure = checkFailures[checkTop]!;
      writes = checkWrites[checkTop]!;
      rewalks = checkRewalks[checkTop]!;
      checkNodes[checkTop] = null;
      checkLinks[checkTop] = null;
      checkFailures[checkTop] = null;
      if (threw) failure ??= { err: error };
      if (failure === null && (current.flags & STATE) === DIRTY) link = null;
    }
  } finally {
    while (checkTop > base) {
      checkTop--;
      checkNodes[checkTop] = null;
      checkLinks[checkTop] = null;
      checkFailures[checkTop] = null;
    }
  }
}

/**
 * Run a computation. A memo that is no longer CLEAN after its run wrote (directly or
 * through what it read) a source that this run had already read: its value may come
 * from old input, and a reader that is itself mid-run did not hear the write. So the
 * memo runs again until a run leaves it CLEAN (R25; a run that threw is not retried:
 * its error is reported), at most MAX_MEMO_RUNS times; then it becomes CLEAN with its previous
 * value (a later write to its sources retries it) and an error matching
 * /memo keeps invalidating itself/ goes to its handler or is thrown to the reader.
 */
function runComputation(node: Computation, runs = 1): void {
  // CLEAN before running, so a write made by this run re-marks it.
  node.flags &= ~STATE;
  // Owner bookkeeping only for computations that have children or cleanups.
  if (node.cleanups !== null || node.children.size > 0) cleanNode(node);
  let flags = node.flags;
  const previousOwner = currentOwner;
  const previousObserver = currentObserver;
  currentOwner = node;
  currentObserver = node;
  node.depsTail = null;
  node.epoch = ++epochCounter;
  node.flags = flags | RUNNING;
  let value: unknown;
  try {
    value = node.fn();
  } catch (err) {
    finishRun(node, previousOwner, previousObserver);
    // A memo that threw is not re-run even if it wrote what it read: its own error is
    // reported. It stays stale (its next read runs it again) and gets STALE_SUBS, so
    // the next write still reaches the readers that got the error.
    if (isStaleMemo(node)) node.flags |= STALE_SUBS;
    if (!dispatchError(node, err)) throw err;
    return;
  }
  finishRun(node, previousOwner, previousObserver);
  if ((flags & MEMO) === 0) return;
  if (isStaleMemo(node)) {
    rerunMemo(node, runs);
    return;
  }
  flags = node.flags;
  if ((flags & HAS_VALUE) === 0 || node.equals === false || !node.equals(node.value, value)) {
    node.value = value;
    node.flags = flags | HAS_VALUE;
    if (node.subsHead !== null) markObservers(node, DIRTY);
  }
}

/** True when a run left a memo stale: it wrote (directly or through what it read) a source it had read. */
function isStaleMemo(node: Computation): boolean {
  return (node.flags & (MEMO | STATE)) > MEMO && !node.disposed;
}

/** Run a memo that its own run made stale again, or fail after MAX_MEMO_RUNS runs (R25). */
function rerunMemo(node: Computation, runs: number): void {
  if (runs < MAX_MEMO_RUNS) {
    runComputation(node, runs + 1);
    return;
  }
  node.flags &= ~STATE;
  const err = new Error(
    `A memo keeps invalidating itself: it wrote a signal it read in each of ${MAX_MEMO_RUNS} runs in a row`,
  );
  if (!dispatchError(node, err)) throw err;
}

function finishRun(node: Computation, previousOwner: Owner | null, previousObserver: Computation | null): void {
  currentOwner = previousOwner;
  currentObserver = previousObserver;
  node.flags &= ~RUNNING;
  // A node disposed by its own run already dropped every dependency.
  if (!node.disposed) trimDeps(node);
}

/* ------------------------------------------------------------------------ */
/* Scheduler                                                                */
/* ------------------------------------------------------------------------ */

/**
 * Drain the queues: each round runs every queued render effect, or, when
 * none are queued, every queued user effect and mount callback. An error
 * without a handler does not stop the flush; the first one is rethrown at
 * the end.
 */
function flush(): void {
  if (flushing) return;
  flushing = true;
  const previousObserver = currentObserver;
  currentObserver = null;
  let failure: Failure | null = null;
  let rounds = 0;
  try {
    while (renderQueue.length > 0 || userQueue.length > 0) {
      if (++rounds > MAX_FLUSH_ROUNDS) {
        discardQueues();
        throw new Error(
          `Maximum update depth exceeded: effects kept writing to signals they read for ${MAX_FLUSH_ROUNDS} flush rounds`,
        );
      }
      if (renderQueue.length > 0) {
        const queue = renderQueue;
        renderQueue = spareRenderQueue;
        spareRenderQueue = queue;
        for (let i = 0; i < queue.length; i++) {
          const entryFailure = runEntry(queue[i]!);
          failure ??= entryFailure;
        }
        queue.length = 0;
      } else {
        const queue = userQueue;
        userQueue = spareUserQueue;
        spareUserQueue = queue;
        for (let i = 0; i < queue.length; i++) {
          const entryFailure = runEntry(queue[i]!);
          failure ??= entryFailure;
        }
        queue.length = 0;
      }
    }
  } finally {
    flushing = false;
    currentObserver = previousObserver;
  }
  if (failure) throw failure.err;
}

function runEntry(entry: QueueEntry): Failure | null {
  try {
    if ((entry.flags & MOUNT) !== 0) {
      const mount = entry as MountEntry;
      if (!mount.node?.disposed) runMount(mount);
    } else {
      const node = entry as Computation;
      if (!node.disposed && (node.flags & STATE) !== CLEAN) runTop(node);
    }
    return null;
  } catch (err) {
    return { err };
  }
}

/**
 * Update a queued computation after its stale computation ancestors, top down,
 * so a parent re-runs (possibly disposing it) before the child runs.
 * A stale user-effect parent of a stale render effect therefore re-runs inside the
 * render round, ahead of mounts/effects queued earlier (as Solid's runTop does; the
 * creation-order rule R2 concerns new nodes only).
 * If an ancestor fails without a handler, the node still runs (it was dequeued and
 * would otherwise stay stale and never be queued again); the first error is rethrown after.
 */
function runTop(node: Computation): void {
  let ancestors: Computation[] | null = null;
  for (let owner = node.parent; owner !== null; owner = owner.parent) {
    if ((owner.flags & COMPUTATION) !== 0 && (owner.flags & STATE) !== CLEAN)
      (ancestors ??= []).push(owner as Computation);
  }
  if (ancestors === null) {
    updateIfStale(node);
    return;
  }
  let failure: Failure | null = null;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const ancestor = ancestors[i]!;
    if (ancestor.disposed || (ancestor.flags & STATE) === CLEAN) continue;
    try {
      updateIfStale(ancestor);
    } catch (err) {
      failure ??= { err };
    }
  }
  if (!node.disposed && (node.flags & STATE) !== CLEAN) {
    try {
      updateIfStale(node);
    } catch (err) {
      failure ??= { err };
    }
  }
  if (failure !== null) throw failure.err;
}

/**
 * After an aborted flush, drop queued work. A dropped effect stays DIRTY (it missed an
 * update) and gets STALE_SUBS, so it re-runs the next time a write reaches it. Memos
 * upstream of it can be left stale (DIRTY or CHECK); marking normally stops at a stale
 * node, so each such memo gets STALE_SUBS too and the next mark passes through it
 * (it recomputes when next read, as usual). Without this, later writes would stop at
 * those memos and the effects would silently never run again.
 */
function discardQueues(): void {
  const dropped: Computation[] = [];
  for (const node of renderQueue) {
    node.flags = (node.flags & ~STATE) | DIRTY | STALE_SUBS;
    dropped.push(node);
  }
  for (const entry of userQueue) {
    if ((entry.flags & MOUNT) !== 0) continue;
    entry.flags = (entry.flags & ~STATE) | DIRTY | STALE_SUBS;
    dropped.push(entry as Computation);
  }
  renderQueue.length = 0;
  userQueue.length = 0;
  flagStaleSources(dropped);
}

/**
 * Give STALE_SUBS to every stale memo upstream of `nodes` (which is used as the stack),
 * so the next mark passes through them to the nodes instead of stopping there.
 */
function flagStaleSources(nodes: Computation[]): void {
  while (nodes.length > 0) {
    for (let link = nodes.pop()!.depsHead; link !== null; link = link.nextDep) {
      const flags = link.source.flags;
      if ((flags & MEMO) !== 0 && (flags & STATE) !== CLEAN && (flags & STALE_SUBS) === 0) {
        link.source.flags = flags | STALE_SUBS;
        nodes.push(link.source as Computation);
      }
    }
  }
}
