/**
 * The ownership tree: creating owners, disposing them (children first, then cleanups
 * last-to-first), error dispatch up the tree, and per-root unique ids. Child owners
 * form an intrusive doubly linked list and cleanups are allocated on first use, so a
 * computation without children or cleanups allocates neither.
 *
 * Its only module state is the fallback unique-id counter (`fallbackRoot`); which owner
 * is current lives in `runtime.ts`, which writes it.
 */
import { unsubscribeAll } from './links.js';
import { COMPUTATION } from './runtime.js';
import { type Computation, DEFAULT_PREFIX, type Failure, NO_CHILDREN, type Owner, type OwnerNode } from './types.js';

/** Flag bit: the owner is in its parent's current child list. Only this module reads or writes it. */
const LISTED = 1 << 8;

/** Used by `nextUniqueId` when no owner up the tree is a root. */
const fallbackRoot = { prefix: DEFAULT_PREFIX, counter: 0 };

/** Append `node` to `parent`'s child list. */
export function adopt(parent: Owner, node: Owner): void {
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
 * stays live (see `createComputation` in runtime.ts). It keeps its parent for handlers
 * and context.
 */
export function createOwnerNode(parent: OwnerNode | null): OwnerNode {
  const disposed = parent?.disposed === true;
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
  const failure = disposeChildren(node);
  const cleanupFailure = runCleanups(node);
  return failure ?? cleanupFailure;
}

/** Dispose every child of `node`, first to last. */
function disposeChildren(node: Owner): Failure | null {
  const children = node.children;
  if (children.size === 0) return null;
  let failure: Failure | null = null;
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
  // Reuse the emptied list unless a child was created meanwhile.
  if (node.children === NO_CHILDREN) node.children = children;
  return failure;
}

/** Run `node`'s cleanups last-to-first. */
function runCleanups(node: Owner): Failure | null {
  const cleanups = node.cleanups;
  if (cleanups === null) return null;
  let failure: Failure | null = null;
  node.cleanups = null;
  for (let i = cleanups.length - 1; i >= 0; i--) {
    try {
      cleanups[i]!();
    } catch (err) {
      failure ??= { err };
    }
  }
  return failure;
}

/** Remove `node` from its parent's child list and forget the parent. */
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

/**
 * Dispose a child during its parent's clean-up. An error from its subtree goes to the
 * child's own handler first (a `catchError` scope); one it does not take, or rethrows,
 * is returned to the parent, which offers it to its own handler or its caller. Each level
 * offers only its own handler, so no handler sees the same error twice.
 */
function disposeChild(node: Owner): Failure | null {
  if (node.disposed) return null;
  node.disposed = true;
  if ((node.flags & COMPUTATION) !== 0) unsubscribeAll(node as Computation);
  const failure = cleanInner(node);
  detach(node);
  const handler = node.errorHandler;
  if (failure === null || handler === null) return failure;
  try {
    handler(failure.err);
    return null;
  } catch (err) {
    return { err };
  }
}

/** Dispose children, then run cleanups last-to-first; keeps the node attached. */
export function cleanNode(node: OwnerNode): void {
  const failure = cleanInner(node as Owner);
  if (failure && !dispatchError(node, failure.err)) throw failure.err;
}

/** Permanently dispose a node (unsubscribing it if it is a computation) and detach it. Idempotent. */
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

/** Invoke the nearest handler; false when none handled it. A rethrowing handler passes the error outwards. */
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

/** `prefix + counter` from the nearest root (module fallback when there is none). */
export function nextUniqueId(node: OwnerNode | null): string {
  let current = node;
  while (current && !current.root) current = current.parent;
  const root = current?.root ?? fallbackRoot;
  return root.prefix + root.counter++;
}
