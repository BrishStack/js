import { memo, signal } from '@brishstack/signals';
import { live } from '../flow/show.js';
import type { Renderable } from '../types.js';
import { type Boundary, BoundaryContext } from './suspense-context.js';

/**
 * Show `fallback` while a resource read under it has no value yet. The children are created once and
 * kept while the fallback shows, so what they started goes on.
 */
export function Suspense(props: { fallback?: Renderable; children: Renderable }): Renderable {
  const [waiting, setWaiting] = signal(0);
  const boundary: Boundary = {
    wait() {
      // Updaters read without subscribing: the read that asks to wait must not depend on the count.
      setWaiting((count) => count + 1);
      return () => setWaiting((count) => count - 1);
    },
  };
  return BoundaryContext.Provider({
    value: boundary,
    get children() {
      // Created here, under the boundary, whether or not they are shown yet.
      const content = live(() => props.children);
      const fallback = live(() => props.fallback);
      return memo(() => {
        // Read before the count: creating the content is what makes resources ask to wait.
        const ready = content();
        return waiting() === 0 ? ready : fallback();
      });
    },
  }) as Renderable;
}
