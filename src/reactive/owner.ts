import { createOwnerNode, dispatchError } from './core/ownership.js';
import { getOwnerNode, queueMount, runRoot, setOwnerNode } from './core/runtime.js';
import type { OwnerNode } from './core/types.js';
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

export function onCleanup(fn: () => void): void {
  const owner = getOwnerNode();
  if (owner && !owner.disposed) (owner.cleanups ??= []).push(fn);
}

export function onMount(fn: () => void | (() => void)): void {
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

export function createContext<T>(defaultValue: T): Context<T> {
  const id = Symbol('brishstack-context');
  return {
    id,
    defaultValue,
    Provider(props) {
      const node = createOwnerNode(getOwnerNode());
      node.contexts = new Map([[id, props.value]]);
      return runWithNode(node, () => props.children);
    },
  };
}

export function useContext<T>(ctx: Context<T>): T {
  for (let node = getOwnerNode(); node; node = node.parent) {
    if (node.contexts?.has(ctx.id)) return node.contexts.get(ctx.id) as T;
  }
  return ctx.defaultValue;
}
