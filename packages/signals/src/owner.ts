import { createOwnerNode, dispatchError } from './core/ownership.js';
import { createMemoNode, getOwnerNode, queueMount, readSource, runRoot, setOwnerNode } from './core/runtime.js';
import type { OwnerNode } from './core/types.js';
import { serverRendering } from './server.js';
import type { Context, Owner } from './types.js';

export function createRoot<T>(fn: (dispose: () => void) => T, options?: { prefix?: string }): T {
  return runRoot(fn, options?.prefix);
}

export function getOwner(): Owner | null {
  return getOwnerNode();
}

function runWithNode<T>(node: OwnerNode | null, fn: () => T): T {
  const previous = getOwnerNode();
  setOwnerNode(node);
  try {
    return fn();
  } finally {
    setOwnerNode(previous);
  }
}

export function runWithOwner<T>(owner: Owner | null, fn: () => T): T {
  return runWithNode(owner as OwnerNode | null, fn);
}

/**
 * Run `fn` when the current owner is disposed or re-runs. Under an owner that is already
 * disposed, `fn` runs at once (as a cleanup returned by `onMount` does); if it throws, the
 * error goes to that owner's handler, or is thrown to the caller when no handler takes it.
 */
export function onCleanup(fn: () => void): void {
  const owner = getOwnerNode();
  if (owner === null) return;
  if (!owner.disposed) {
    (owner.cleanups ??= []).push(fn);
    return;
  }
  try {
    fn();
  } catch (err) {
    if (!dispatchError(owner, err)) throw err;
  }
}

export function onMount(fn: () => void | (() => void)): void {
  if (serverRendering) return;
  queueMount(getOwnerNode(), fn);
}

export function catchError<T>(fn: () => T, handler: (err: unknown) => void): T | undefined {
  const node = createOwnerNode(getOwnerNode());
  node.errorHandler = handler;
  try {
    return runWithNode(node, fn);
  } catch (err) {
    if (!dispatchError(node, err)) throw err;
    return undefined;
  }
}

/**
 * Children that are functions (an accessor such as `{ready() && <List />}`) run later, in whatever
 * computation reads them, which is outside the Provider and would not find its value. Each is made
 * a memo here, inside the Provider's own scope: it finds the value, re-runs when what it reads
 * changes, and disposes what it created on each run. A function with parameters is not an accessor
 * and is left alone.
 */
function inScope(value: unknown): unknown {
  if (typeof value === 'function') {
    if (value.length > 0) return value;
    const node = createMemoNode(() => inScope((value as () => unknown)()), Object.is);
    return () => readSource(node);
  }
  return Array.isArray(value) ? value.map(inScope) : value;
}

export function createContext<T>(defaultValue: T): Context<T> {
  const id = Symbol('brishstack-context');
  return {
    id,
    defaultValue,
    Provider(props) {
      const node = createOwnerNode(getOwnerNode());
      node.contexts = new Map([[id, props.value]]);
      return runWithNode(node, () => inScope(props.children));
    },
  };
}

export function useContext<T>(ctx: Context<T>): T {
  for (let node = getOwnerNode(); node; node = node.parent) {
    if (node.contexts?.has(ctx.id)) return node.contexts.get(ctx.id) as T;
  }
  return ctx.defaultValue;
}
