/**
 * The hot path of the reactive engine: the tracking context, sources and
 * computations, propagation (marking and the CHECK walk) and the scheduler.
 *
 * It uses the three-state push-pull algorithm: a write marks direct observers DIRTY
 * and everything downstream of a memo CHECK; a stale computation re-checks its memo
 * sources in order before deciding to re-run, so no computation sees a mix of old and
 * new values (glitch-free). State and kind live in one `flags` integer; marking and the
 * CHECK walk are iterative (explicit stacks), so long memo chains do not grow the JS
 * stack; every node kind is created by one object literal with a fixed field order.
 *
 * The hot mutable engine state lives in this module, because this module is what
 * writes it: ES module imports are read-only bindings, so moving the context, the
 * hold depth or the queues to another module would put accessor calls on the hot path.
 * The link lists (`links.ts`) keep no state; the ownership tree (`ownership.ts`) keeps
 * only the fallback unique-id counter, which nothing on the hot path touches.
 * See docs/engine.md for the whole picture and the invariants.
 */
import { track, trimDeps } from './links.js';
import { adopt, cleanNode, createOwnerNode, disposeNode, dispatchError } from './ownership.js';
import {
  type Computation,
  DEFAULT_PREFIX,
  type EqualsFn,
  type Failure,
  type Link,
  type MountEntry,
  NO_CHILDREN,
  type Owner,
  type OwnerNode,
  type QueueEntry,
  type Source,
  type SourceNode,
} from './types.js';

/* ------------------------------------------------------------------------ */
/* Flag bits and limits                                                     */
/* ------------------------------------------------------------------------ */

// Defined here, not imported: V8 does not fold an imported constant, so each `flags & X`
// on the hot path would load it through the module binding (measured: the diamond
// scenario about 20% slower). `ownership.ts` imports the one bit it needs.

// The low two bits are the state; CHECK is what alien-signals calls "pending".
const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;
const STATE = 3;
const MEMO = 1 << 2;
const RENDER = 1 << 3;
const USER = 1 << 4;
export const COMPUTATION = MEMO | RENDER | USER;
/** The computation's fn is running. Reading a running memo is a cycle. */
const RUNNING = 1 << 5;
const HAS_VALUE = 1 << 6;
/** Marks a queued mount callback (shares the user queue with effects). */
const MOUNT = 1 << 7;
// 1 << 8 is LISTED, which only ownership.ts uses.
/**
 * Set by an aborted flush on the effects it dropped and on the stale memos above them:
 * the next mark that reaches such a node passes through it (a memo) or queues it (an
 * effect) instead of stopping there because the node is already stale.
 */
const STALE_SUBS = 1 << 9;

const MAX_FLUSH_ROUNDS = 10000;
/** Runs in a row of a memo that keeps writing what it read (R25). */
const MAX_MEMO_RUNS = 100;

/* ------------------------------------------------------------------------ */
/* State                                                                    */
/* ------------------------------------------------------------------------ */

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

// Reused explicit stack for marking.
const markStack: (Link | null)[] = [];
// Reused explicit stack for the CHECK walk: the nodes that descended into the node
// being checked, with each one's walk state, in parallel arrays (see updateIfStale).
const checkNodes: (Computation | null)[] = [];
const checkLinks: (Link | null)[] = [];
const checkFailures: (Failure | null)[] = [];
const checkWrites: number[] = [];
const checkRewalks: number[] = [];
let checkTop = 0;

/* ------------------------------------------------------------------------ */
/* Tracking context                                                         */
/* ------------------------------------------------------------------------ */

export function getOwnerNode(): OwnerNode | null {
  return currentOwner;
}

export function setOwnerNode(node: OwnerNode | null): void {
  currentOwner = node as Owner | null;
}

/** Run `fn` without subscribing the running computation to what it reads. */
export function untrack<T>(fn: () => T): T {
  const previous = currentObserver;
  currentObserver = null;
  try {
    return fn();
  } finally {
    currentObserver = previous;
  }
}

/** True while a live computation is running and subscribes to what it reads (false inside `untrack`). */
export function isTracking(): boolean {
  return currentObserver !== null && !currentObserver.disposed;
}

/**
 * Run `fn` untracked in a new root owned by the current owner (created disposed under a
 * disposed owner); queued effects flush after the outermost root/batch.
 */
export function runRoot<T>(fn: (dispose: () => void) => T, prefix: string | undefined): T {
  const root = createOwnerNode(currentOwner);
  root.root = { prefix: prefix ?? DEFAULT_PREFIX, counter: 0 };
  const previousOwner = currentOwner;
  const previousObserver = currentObserver;
  const depth = holdDepth;
  currentOwner = root as Owner;
  currentObserver = null;
  holdDepth = depth + 1;
  let result: T;
  try {
    result = fn(() => disposeNode(root));
  } catch (err) {
    currentOwner = previousOwner;
    currentObserver = previousObserver;
    holdDepth = depth;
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
  holdDepth = depth;
  if (depth === 0) flush();
  return result;
}

/** Run `fn` holding the scheduler; queued effects flush after the outermost root/batch. */
export function runUpdates<T>(fn: () => T): T {
  const depth = holdDepth;
  holdDepth = depth + 1;
  try {
    return fn();
  } finally {
    holdDepth = depth;
    if (depth === 0) flush();
  }
}

/* ------------------------------------------------------------------------ */
/* Sources and computations                                                 */
/* ------------------------------------------------------------------------ */

/** A writable source holding `value` (a signal). */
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
  const disposed = parent?.disposed === true;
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

/**
 * A lazy derived source owned by the current owner: computed on first read, recomputed
 * when read while stale. Under a disposed owner it is computed once, untracked.
 */
export function createMemoNode<T>(fn: () => T, equals: EqualsFn<T>): SourceNode<T> {
  // Lazy: nothing runs until the first read.
  return createComputation(fn, MEMO, equals as EqualsFn<unknown>) as SourceNode<T>;
}

/**
 * An effect owned by the current owner: a render effect runs now, a user effect at the
 * end of the outermost root/batch (now if none). Under a disposed owner it never runs.
 */
export function createComputationNode(fn: () => void, render: boolean): OwnerNode {
  const node = createComputation(fn, render ? RENDER : USER, false);
  if (node.disposed) return node;
  if (render) {
    // Hold so writes made by the first run are flushed after it, not inside it.
    const depth = holdDepth;
    holdDepth = depth + 1;
    try {
      runComputation(node);
    } finally {
      holdDepth = depth;
      if (depth === 0) flush();
    }
  } else {
    userQueue.push(node);
    if (holdDepth === 0) flush();
  }
  return node;
}

/** Current value; subscribes the running computation; brings a stale memo up to date first. */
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
  const depth = holdDepth;
  holdDepth = depth + 1;
  let failure: Failure | null = null;
  try {
    // A DIRTY memo runs directly: one stack frame less per level of a first read down a long chain.
    if ((memo.flags & STATE) === DIRTY) runComputation(memo);
    else updateIfStale(memo);
  } catch (err) {
    // Only reached for a memo that was not running (readSource throws first for one that
    // is). A RangeError near the stack limit can skip the run's own finishRun, so clear
    // RUNNING here, or every later read of this memo would report a cycle.
    memo.flags &= ~RUNNING;
    failure = { err };
  }
  // Restore the depth seen on entry rather than decrementing: see "Stack overflow" in docs/engine.md.
  holdDepth = depth;
  if (depth === 0 && !flushing && (renderQueue.length > 0 || userQueue.length > 0)) {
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

/** Write a signal node (a function argument is an updater); notifies observers and flushes unless held. Returns the stored value. */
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

/* ------------------------------------------------------------------------ */
/* Propagation: marking                                                     */
/* ------------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------------ */
/* Propagation: the CHECK walk                                              */
/* ------------------------------------------------------------------------ */

/**
 * Bring a stale computation up to date. A DIRTY node re-runs. A CHECK node first
 * brings its memo sources up to date, in order, and re-runs only if one of them
 * changed (which marks it DIRTY). The walk over CHECK memos is iterative: the node
 * being checked is in locals, and the nodes it descended from are saved on the check
 * stack (`saveCheckFrame`). Each step scans the node's sources: a DIRTY memo source
 * runs, a CHECK memo source is descended into. When the scan ends, the sources are
 * scanned again if a memo run wrote a signal meanwhile (bounded, see
 * `stopRechecking`); then the node is settled (`settleChecked`) and the node below
 * resumes with its outcome. A memo source that fails is the node's error: every other
 * stale memo source is still brought up to date, then the node becomes CLEAN (it stays
 * subscribed, so it retries on the next change) and the error goes to its handler or
 * is thrown.
 *
 * The scan loop stays inline: as a separate function it made the 1,000-memo chain
 * benchmark about 10% slower (one call per level of the walk).
 */
function updateIfStale(node: Computation): void {
  const state = node.flags & STATE;
  if (state === DIRTY) {
    runComputation(node);
    return;
  }
  if (state === CHECK) checkWalk(node);
}

/** The CHECK walk of `updateIfStale`, from a CHECK node. */
function checkWalk(node: Computation): void {
  const base = checkTop;
  let current = node;
  let link = node.depsHead;
  let failure: Failure | null = null;
  // `writeCounter` when the scan of `current` started, and how often its sources were scanned again.
  let writes = writeCounter;
  let rewalks = 0;
  try {
    for (;;) {
      // Scan the sources from `link`. A failing DIRTY memo source does not stop the scan:
      // every other stale memo source must still be brought up to date, or later writes
      // to its sources would find it DIRTY and stop there. The scan stops at a CHECK memo
      // source (descend), or when `current` became DIRTY (re-running it re-reads the rest).
      while (link !== null) {
        const source = link.source;
        // Read the next link first: a memo run below may dispose `current`, which clears its links.
        const next: Link | null = link.nextDep;
        if ((source.flags & MEMO) !== 0) {
          const memo = source as Computation;
          const memoState = memo.flags & STATE;
          if (memoState !== CLEAN && !memo.disposed) {
            if (memoState === CHECK) break;
            try {
              runComputation(memo);
            } catch (err) {
              failure ??= { err };
            }
          }
          if (failure === null && (current.flags & STATE) === DIRTY) {
            link = null;
            break;
          }
        }
        link = next;
      }
      if (link !== null) {
        // `link.source` is a CHECK memo: check it first, then resume after it.
        const memo = link.source as Computation;
        saveCheckFrame(current, link.nextDep, failure, writes, rewalks);
        current = memo;
        link = memo.depsHead;
        failure = null;
        writes = writeCounter;
        rewalks = 0;
        continue;
      }
      // A memo run during the scan wrote a signal: a source checked earlier may be stale
      // again (that mark stopped at this CHECK node), so check the sources again first.
      // A DIRTY node re-runs and reads them anyway.
      if (writes !== writeCounter && (failure !== null || (current.flags & STATE) !== DIRTY)) {
        if (failure === null && ++rewalks < MAX_MEMO_RUNS) {
          writes = writeCounter;
          link = current.depsHead;
          continue;
        }
        failure = stopRechecking(current, failure);
      }
      const outcome = settleChecked(current, failure);
      if (checkTop === base) {
        if (outcome !== null) throw outcome.err;
        return;
      }
      // Resume the node that descended into `current`.
      checkTop--;
      current = checkNodes[checkTop]!;
      link = checkLinks[checkTop]!;
      failure = checkFailures[checkTop]!;
      writes = checkWrites[checkTop]!;
      rewalks = checkRewalks[checkTop]!;
      clearCheckFrame(checkTop);
      failure ??= outcome;
      // The settled memo changed and marked this node DIRTY: stop scanning, re-run it.
      if (failure === null && (current.flags & STATE) === DIRTY) link = null;
    }
  } finally {
    while (checkTop > base) clearCheckFrame(--checkTop);
  }
}

/** Push the node being checked (with where its scan stopped) while the walk checks one of its sources. */
function saveCheckFrame(
  node: Computation,
  link: Link | null,
  failure: Failure | null,
  writes: number,
  rewalks: number,
): void {
  checkNodes[checkTop] = node;
  checkLinks[checkTop] = link;
  checkFailures[checkTop] = failure;
  checkWrites[checkTop] = writes;
  checkRewalks[checkTop] = rewalks;
  checkTop++;
}

/** Release the objects a popped check frame holds. */
function clearCheckFrame(index: number): void {
  checkNodes[index] = null;
  checkLinks[index] = null;
  checkFailures[index] = null;
}

/**
 * Stop re-checking `node`'s sources: it failed, or MAX_MEMO_RUNS scans in a row found
 * them written again (memos that keep writing each other's sources). Its stale sources
 * are flagged, as an aborted flush does, so the next write still reaches it. Returns
 * its failure, or the error that it keeps being invalidated.
 */
function stopRechecking(node: Computation, failure: Failure | null): Failure {
  failure ??= {
    err: new Error(
      `A memo keeps invalidating itself or other memos: their sources were checked ${MAX_MEMO_RUNS} times in a row`,
    ),
  };
  flagStaleSources([node]);
  return failure;
}

/**
 * Settle `node` once its sources are checked: a failure goes to its handler (the node
 * becomes CLEAN), a DIRTY node re-runs, and otherwise the node becomes CLEAN. Returns
 * the error to pass on (to the node below on the check stack, or thrown), or null.
 */
function settleChecked(node: Computation, failure: Failure | null): Failure | null {
  if (failure !== null) {
    node.flags &= ~STATE;
    try {
      return dispatchError(node, failure.err) ? null : failure;
    } catch (err) {
      return { err };
    }
  }
  if ((node.flags & STATE) === DIRTY) {
    try {
      runComputation(node);
    } catch (err) {
      return { err };
    }
    return null;
  }
  node.flags &= ~STATE;
  return null;
}

/* ------------------------------------------------------------------------ */
/* Propagation: running                                                     */
/* ------------------------------------------------------------------------ */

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

/** Queue `fn` with user effects for the end of the outermost root/batch, or run it now when none is active. */
export function queueMount(node: OwnerNode | null, fn: () => void | (() => void)): void {
  const entry: MountEntry = { flags: MOUNT, node, fn };
  userQueue.push(entry);
  if (holdDepth === 0) flush();
}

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
      // Swap each queue with its spare while draining it, so entries queued meanwhile wait for the next round.
      let roundFailure: Failure | null;
      if (renderQueue.length > 0) {
        const queue = renderQueue;
        renderQueue = spareRenderQueue;
        spareRenderQueue = queue;
        roundFailure = runQueue(queue);
      } else {
        const queue = userQueue;
        userQueue = spareUserQueue;
        spareUserQueue = queue;
        roundFailure = runQueue(queue);
      }
      failure ??= roundFailure;
    }
  } finally {
    flushing = false;
    currentObserver = previousObserver;
  }
  if (failure) throw failure.err;
}

/** Run every entry of a drained queue, then empty it. Returns the first error. */
function runQueue(queue: QueueEntry[]): Failure | null {
  let failure: Failure | null = null;
  for (let i = 0; i < queue.length; i++) {
    const entryFailure = runEntry(queue[i]!);
    failure ??= entryFailure;
  }
  queue.length = 0;
  return failure;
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
