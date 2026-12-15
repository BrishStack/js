import {
  effect,
  getOwner,
  onCleanup,
  onMount as onRootMount,
  runWithOwner,
  untrack,
  useContext,
} from '@brishstack/signals';
import { BoundaryContext } from './async/suspense-context.js';

/**
 * Run `fn` once, when what was created is in place: after the current root or batch, and under a
 * `<Suspense>` that is waiting, when its content is on the page. A function it returns is a cleanup.
 */
export function onMount(fn: () => void | (() => void)): void {
  const boundary = useContext(BoundaryContext);
  if (!boundary) {
    onRootMount(fn);
    return;
  }
  const owner = getOwner();
  onRootMount(() => {
    let done = false;
    runWithOwner(owner, () =>
      // A user effect: it runs after the render effects that put the content on the page.
      effect(() => {
        if (done || boundary.suspended()) return;
        done = true;
        untrack(() => {
          const cleanup = fn();
          // For the component's owner, not for this effect.
          if (typeof cleanup === 'function') runWithOwner(owner, () => onCleanup(cleanup));
        });
      }),
    );
  });
}
