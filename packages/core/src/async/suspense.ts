import { memo, signal, useContext, type Accessor } from '@brishstack/signals';
import { live } from '../flow/show.js';
import type { Renderable } from '../types.js';
import { type Boundary, BoundaryContext } from './suspense-context.js';

/**
 * Show `fallback` while a resource read under it has no value yet. The children are created once and
 * kept while the fallback shows, so what they started goes on.
 */
export function Suspense(props: { fallback?: Renderable; children: Renderable }): Renderable {
  const parent = useContext(BoundaryContext);
  const [waiting, setWaiting] = signal(0);
  const pending = memo(() => waiting() > 0);
  const boundary: Boundary = {
    wait() {
      // Updaters read without subscribing: the read that asks to wait must not depend on the count.
      setWaiting((count) => count + 1);
      return () => setWaiting((count) => count - 1);
    },
    suspended: () => pending() || !!parent?.suspended(),
  };
  const content = BoundaryContext.Provider({
    value: boundary,
    get children() {
      return live(() => props.children);
    },
  }) as Accessor<Renderable>;
  // Outside the boundary, so that what it reads is not this boundary's to wait for; and made anew
  // each time it shows, so that nothing of it keeps running behind the content.
  const fallback = memo(() => (pending() ? live(() => props.fallback) : undefined));
  return memo(() => {
    // Read before `pending`: creating the content is what makes resources ask to wait.
    const ready = content();
    // Read either way: a memo is recomputed when read, and that is what disposes a hidden fallback.
    const other = fallback();
    return pending() ? other : ready;
  });
}
