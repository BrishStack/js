import { DEV } from '@brishstack/signals/internal';
import { children } from '../props.js';
import { memo, untrack } from '@brishstack/signals';
import type { Accessor } from '@brishstack/signals';
import type { Renderable } from '../types.js';

/** What a `Show` or `Match` renders: a renderable, or a callback that gets the truthy `when` value. */
export type BranchChildren<T> = Renderable | ((value: Accessor<NonNullable<T>>) => Renderable);

export interface Case {
  readonly when: unknown;
  readonly children: unknown;
}

/** Warn when a component gets a signal where it expects the value (an easy mistake without a compiler). */
export function checkValue<T>(value: T, name: string): T {
  if (DEV && typeof value === 'function' && !value.length) {
    console.warn(`@brishstack/js: <${name}> got a function; pass its value`);
  }
  return value;
}

/**
 * A live view of what `read` returns. It is read and its nested accessors are resolved in memos of
 * the current owner, so what they create has that owner's context and is disposed with it.
 */
export const live: (read: () => unknown) => Accessor<Renderable> = children as (
  read: () => unknown,
) => Accessor<Renderable>;

/** Render the case `pick` returns, or `props.fallback`; only a change of case renders again. */
export function choose(pick: () => Case | undefined, props: { readonly fallback?: Renderable }): Renderable {
  const active = memo(pick);
  return memo(() => {
    const match = active();
    if (!match) return live(() => props.fallback);
    // The last truthy value: a branch on its way out, or its event handler, still reads one.
    let last = untrack(() => match.when);
    const value = () => (last = match.when || last);
    return live(() => {
      const child = match.children;
      // A function with a parameter is the callback form; one without is a live renderable.
      return typeof child === 'function' && child.length ? untrack(() => child(value)) : child;
    });
  });
}

/**
 * Render `children` while `when` is truthy, else `fallback`. The branch is re-created only when
 * truthiness flips; a `children` callback gets an accessor for the value.
 */
export function Show<T>(props: { when: T; fallback?: Renderable; children: BranchChildren<T> }): Renderable {
  return choose(() => (checkValue(props.when, 'Show') ? props : undefined), props);
}
