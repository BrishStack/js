import { children } from '../reactive/props.js';
import { memo } from '../reactive/signal.js';
import type { Renderable } from '../web/types.js';
import { type BranchChildren, type Case, checkValue, choose } from './show.js';

/** Render the first `Match` among `children` whose `when` is truthy, else `fallback`. */
export function Switch(props: { fallback?: Renderable; children: Renderable }): Renderable {
  const cases = children(memo(() => props.children));
  // `find` stops at the first truthy one, so the later conditions are not read.
  return choose(() => (cases.toArray() as Case[]).find((c) => checkValue(c.when, 'Match')), props);
}

/** One case of a `Switch`; it renders nothing on its own, so use it only inside one. */
export function Match<T>(props: { when: T; children: BranchChildren<T> }): Renderable {
  // `Switch` reads the props themselves, lazily.
  return props as unknown as Renderable;
}
