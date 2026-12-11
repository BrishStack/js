import type { Owner } from '../types.js';

const DEFAULT_PREFIX = 'bs-';

export interface OwnerNode extends Owner {
  parent: OwnerNode | null;
  cleanups: (() => void)[];
  children: Set<OwnerNode>;
  disposed: boolean;
  contexts: Map<symbol, unknown> | null;
  errorHandler: ((err: unknown) => void) | null;
  /** Set only on roots: the unique-id prefix and counter. */
  root: { prefix: string; counter: number } | null;
}

interface MountEntry {
  node: OwnerNode | null;
  fn: () => void | (() => void);
}

let currentOwner: OwnerNode | null = null;
let rootDepth = 0;
let mountQueue: MountEntry[] = [];
const fallbackRoot = { prefix: DEFAULT_PREFIX, counter: 0 };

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

type Failure = { err: unknown };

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

function disposeChild(node: OwnerNode): Failure | null {
  if (node.disposed) return null;
  node.disposed = true;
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
  const previous = currentOwner;
  currentOwner = root;
  rootDepth++;
  let result: T;
  try {
    result = fn(() => disposeNode(root));
  } catch (err) {
    currentOwner = previous;
    if (--rootDepth === 0) mountQueue = [];
    throw err;
  }
  currentOwner = previous;
  if (--rootDepth === 0) flushMounts();
  return result;
}

export function queueMount(node: OwnerNode | null, fn: () => void | (() => void)): void {
  if (rootDepth > 0) {
    mountQueue.push({ node, fn });
    return;
  }
  runMount({ node, fn });
}

function flushMounts(): void {
  const queue = mountQueue;
  mountQueue = [];
  let failure: { err: unknown } | null = null;
  // The queue can grow while it flushes, so index rather than iterate a snapshot.
  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i]!;
    if (entry.node?.disposed) continue;
    try {
      runMount(entry);
    } catch (err) {
      failure ??= { err };
    }
  }
  if (failure) throw failure.err;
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
