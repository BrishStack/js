import type { EqualsFn, OwnerNode, SourceNode } from './api.js';

/**
 * The array engine: sources and observers are kept in arrays with
 * swap-remove slot indexes, and updates use the three-state push-pull
 * algorithm. A write marks direct observers DIRTY and everything downstream
 * of a memo CHECK; a stale computation re-checks its memo sources in order
 * before deciding to re-run, so no computation sees a mix of old and new
 * values (glitch-free).
 */

const DEFAULT_PREFIX = 'bs-';
const MAX_FLUSH_ROUNDS = 10000;

// Typed `number` so comparisons are not narrowed: state changes behind TypeScript's back during updates.
const CLEAN: number = 0;
const CHECK: number = 1;
const DIRTY: number = 2;

const MEMO = 0;
const RENDER = 1;
const USER = 2;

/** A signal or (as part of `Computation`) a memo. */
interface Source extends SourceNode<unknown> {
  value: unknown;
  equals: EqualsFn<unknown>;
  /** Computations reading this source, and each one's index in that computation's `sources`. */
  observers: Computation[];
  observerSlots: number[];
  /** Non-null exactly on memos. */
  fn: (() => unknown) | null;
}

/** A memo or an effect: an owner that tracks the sources it reads. */
interface Computation extends OwnerNode, Source {
  fn: () => unknown;
  kind: typeof MEMO | typeof RENDER | typeof USER;
  /** CLEAN, CHECK or DIRTY. */
  state: number;
  /** True while a memo's fn runs; reading it then is a cycle. */
  computing: boolean;
  hasValue: boolean;
  /** Sources read on the last run, and this computation's index in each one's `observers`. */
  sources: Source[];
  sourceSlots: number[];
}

interface MountEntry {
  mount: true;
  node: OwnerNode | null;
  fn: () => void | (() => void);
}

type QueueEntry = Computation | MountEntry;
type Failure = { err: unknown };

let currentOwner: OwnerNode | null = null;
let currentObserver: Computation | null = null;
/** Open roots and batches; effects wait for the outermost to end. */
let holdDepth = 0;
let flushing = false;
// Each queue has a spare array that it swaps with while draining, so a flush allocates nothing.
let renderQueue: Computation[] = [];
let spareRenderQueue: Computation[] = [];
/** User effects and mount callbacks share one queue so they run in creation order. */
let userQueue: QueueEntry[] = [];
let spareUserQueue: QueueEntry[] = [];
const fallbackRoot = { prefix: DEFAULT_PREFIX, counter: 0 };

/* ------------------------------------------------------------------------ */
/* Ownership                                                                */
/* ------------------------------------------------------------------------ */

export function getOwnerNode(): OwnerNode | null {
  return currentOwner;
}

export function setOwnerNode(node: OwnerNode | null): void {
  currentOwner = node;
}

export function createOwnerNode(parent: OwnerNode | null): OwnerNode {
  const node: OwnerNode = {
    parent,
    cleanups: [],
    children: new Set(),
    disposed: false,
    contexts: null,
    errorHandler: null,
    root: null,
  };
  if (parent && !parent.disposed) parent.children.add(node);
  return node;
}

/** Dispose children, then run cleanups last-to-first; every step runs even if one throws. */
function cleanInner(node: OwnerNode): Failure | null {
  // When several children or cleanups throw, only the first error is surfaced; the rest are dropped by design.
  let failure: Failure | null = null;
  if (node.children.size > 0) {
    for (const child of Array.from(node.children)) {
      const childFailure = disposeChild(child);
      failure ??= childFailure;
    }
    node.children.clear();
  }
  if (node.cleanups.length > 0) {
    const cleanups = node.cleanups.slice();
    node.cleanups.length = 0;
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

function detach(node: OwnerNode): void {
  if (node.parent) {
    node.parent.children.delete(node);
    node.parent = null;
  }
}

function isComputation(node: OwnerNode): node is Computation {
  return 'sources' in node;
}

function disposeChild(node: OwnerNode): Failure | null {
  if (node.disposed) return null;
  node.disposed = true;
  if (isComputation(node)) unsubscribe(node);
  try {
    return cleanInner(node);
  } finally {
    detach(node);
  }
}

export function cleanNode(node: OwnerNode): void {
  const failure = cleanInner(node);
  if (failure && !dispatchError(node, failure.err)) throw failure.err;
}

export function disposeNode(node: OwnerNode): void {
  if (node.disposed) return;
  node.disposed = true;
  if (isComputation(node)) unsubscribe(node);
  try {
    const failure = cleanInner(node);
    if (failure && !dispatchError(node, failure.err)) throw failure.err;
  } finally {
    detach(node);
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
  currentOwner = root;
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
  userQueue.push({ mount: true, node, fn });
  if (holdDepth === 0) flush();
}

function runMount({ node, fn }: MountEntry): void {
  const previous = currentOwner;
  currentOwner = node;
  try {
    const cleanup = fn();
    if (typeof cleanup === 'function' && node && !node.disposed) node.cleanups.push(cleanup);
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
    value,
    equals: equals as EqualsFn<unknown>,
    observers: [],
    observerSlots: [],
    fn: null,
  };
  return source as SourceNode<T>;
}

function createComputation(fn: () => unknown, kind: Computation['kind'], equals: EqualsFn<unknown>): Computation {
  const node: Computation = {
    parent: currentOwner,
    cleanups: [],
    children: new Set(),
    disposed: false,
    contexts: null,
    errorHandler: null,
    root: null,
    value: undefined,
    equals,
    observers: [],
    observerSlots: [],
    fn,
    kind,
    state: DIRTY,
    computing: false,
    hasValue: false,
    sources: [],
    sourceSlots: [],
  };
  if (currentOwner && !currentOwner.disposed) currentOwner.children.add(node);
  return node;
}

export function createMemoNode<T>(fn: () => T, equals: EqualsFn<T>): SourceNode<T> {
  // Lazy: nothing runs until the first read.
  return createComputation(fn, MEMO, equals as EqualsFn<unknown>) as SourceNode<T>;
}

export function createComputationNode(fn: () => void, render: boolean): OwnerNode {
  const node = createComputation(fn, render ? RENDER : USER, false);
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
  if (source.fn !== null) {
    const memo = source as Computation;
    if (memo.computing) throw new Error('Cycle detected: a memo read itself while computing');
    if (memo.state !== CLEAN && !memo.disposed) {
      try {
        updateIfStale(memo);
      } catch (err) {
        // Stay subscribed to a failing memo so the reader re-runs once it recovers.
        if (currentObserver !== null && !currentObserver.disposed) track(source);
        throw err;
      }
    }
  }
  if (currentObserver !== null && !currentObserver.disposed) track(source);
  return source.value as T;
}

export function writeSource<T>(node: SourceNode<T>, next: T | ((prev: T) => T)): T {
  const source = node as Source;
  const value = typeof next === 'function' ? (next as (prev: T) => T)(source.value as T) : next;
  if (source.equals === false || !source.equals(source.value, value)) {
    source.value = value;
    if (source.observers.length > 0) {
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

/** Subscribe the running computation to `source`. */
function track(source: Source): void {
  const observer = currentObserver!;
  const sources = observer.sources;
  // Skip the common repeated read; other duplicates are harmless.
  if (sources.length > 0 && sources[sources.length - 1] === source) return;
  observer.sourceSlots.push(source.observers.length);
  source.observers.push(observer);
  source.observerSlots.push(sources.length);
  sources.push(source);
}

/** Remove `node` from every source it reads (swap-remove, fixing the moved edge's slot). */
function unsubscribe(node: Computation): void {
  const sources = node.sources;
  const slots = node.sourceSlots;
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i]!;
    const slot = slots[i]!;
    const movedObserver = source.observers.pop()!;
    const movedSlot = source.observerSlots.pop()!;
    if (slot < source.observers.length) {
      source.observers[slot] = movedObserver;
      source.observerSlots[slot] = movedSlot;
      movedObserver.sourceSlots[movedSlot] = slot;
    }
  }
  sources.length = 0;
  slots.length = 0;
}

/** Raise observers to `state`; a memo leaving CLEAN marks its own observers CHECK, an effect leaving CLEAN is queued. */
function markObservers(source: Source, state: number): void {
  const observers = source.observers;
  for (let i = 0; i < observers.length; i++) {
    const observer = observers[i]!;
    if (observer.state >= state) continue;
    const wasClean = observer.state === CLEAN;
    observer.state = state;
    if (!wasClean) continue;
    if (observer.kind === MEMO) {
      if (observer.observers.length > 0) markObservers(observer, CHECK);
    } else if (observer.kind === RENDER) {
      renderQueue.push(observer);
    } else {
      userQueue.push(observer);
    }
  }
}

/** Bring a stale computation up to date: a CHECK node first updates its memo sources and re-runs only if one changed. */
function updateIfStale(node: Computation): void {
  if (node.state === CHECK) {
    let failure: Failure | null = null;
    const sources = node.sources;
    for (let i = 0; i < sources.length; i++) {
      const source = sources[i]!;
      if (source.fn !== null) {
        const memo = source as Computation;
        if (memo.state !== CLEAN && !memo.disposed) {
          try {
            updateIfStale(memo);
          } catch (err) {
            // Keep going: every other stale memo source must still be brought up to date,
            // or later writes to its sources would find it DIRTY and stop there.
            failure ??= { err };
          }
        }
        // A changed memo marked this node DIRTY; re-running re-reads the rest.
        if (failure === null && node.state === DIRTY) break;
      }
    }
    if (failure !== null) {
      // A source failing to update is this node's error; it stays subscribed and retries on the next change.
      node.state = CLEAN;
      if (!dispatchError(node, failure.err)) throw failure.err;
      return;
    }
  }
  if (node.state === DIRTY) runComputation(node);
  else node.state = CLEAN;
}

function runComputation(node: Computation): void {
  // CLEAN before running, so a write made by this run re-marks it.
  node.state = CLEAN;
  cleanNode(node);
  unsubscribe(node);
  const previousOwner = currentOwner;
  const previousObserver = currentObserver;
  currentOwner = node;
  currentObserver = node;
  node.computing = node.kind === MEMO;
  let value: unknown;
  try {
    value = node.fn();
  } catch (err) {
    if (!dispatchError(node, err)) throw err;
    return;
  } finally {
    currentOwner = previousOwner;
    currentObserver = previousObserver;
    node.computing = false;
  }
  if (node.kind !== MEMO) return;
  if (!node.hasValue || node.equals === false || !node.equals(node.value, value)) {
    node.value = value;
    node.hasValue = true;
    if (node.observers.length > 0) markObservers(node, DIRTY);
  }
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
    if ('mount' in entry) {
      if (!entry.node?.disposed) runMount(entry);
    } else if (!entry.disposed && entry.state !== CLEAN) {
      runTop(entry);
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
    if (isComputation(owner) && owner.state !== CLEAN) (ancestors ??= []).push(owner);
  }
  if (ancestors === null) {
    updateIfStale(node);
    return;
  }
  let failure: Failure | null = null;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const ancestor = ancestors[i]!;
    if (ancestor.disposed || ancestor.state === CLEAN) continue;
    try {
      updateIfStale(ancestor);
    } catch (err) {
      failure ??= { err };
    }
  }
  if (!node.disposed && node.state !== CLEAN) {
    try {
      updateIfStale(node);
    } catch (err) {
      failure ??= { err };
    }
  }
  if (failure !== null) throw failure.err;
}

/**
 * After an aborted flush, drop queued work: the dropped effects become CLEAN.
 * Memos upstream of them can be left DIRTY; such a memo stays DIRTY until it is
 * next read, and later writes to its sources do NOT repair it (marking stops at
 * an already-DIRTY memo), so effects behind it stay idle until then.
 */
function discardQueues(): void {
  for (const node of renderQueue) node.state = CLEAN;
  for (const entry of userQueue) if (!('mount' in entry)) entry.state = CLEAN;
  renderQueue.length = 0;
  userQueue.length = 0;
}
