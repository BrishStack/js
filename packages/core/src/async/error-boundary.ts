import { catchError, memo, signal, untrack } from '@brishstack/signals';
import { live } from '../flow/show.js';
import type { Renderable } from '../types.js';

export type ErrorFallback = Renderable | ((error: unknown, reset: () => void) => Renderable);

/**
 * Show `fallback` when creating or updating anything under it throws. `reset` creates the children
 * anew. Errors in event handlers and in callbacks of your own are not caught.
 */
export function ErrorBoundary(props: { fallback: ErrorFallback; children: Renderable }): Renderable {
  const [failure, setFailure] = signal<{ error: unknown } | undefined>(undefined);
  const reset = () => setFailure(() => undefined);
  return memo(() => {
    const failed = failure();
    if (failed) {
      return live(() => {
        const { fallback } = props;
        // A function is called with the error; anything else is shown, and stays live.
        return typeof fallback === 'function'
          ? untrack(() => (fallback as (error: unknown, reset: () => void) => Renderable)(failed.error, reset))
          : fallback;
      });
    }
    return catchError(
      () => {
        const content = live(() => props.children);
        // Read now, so that an error while creating them is caught here.
        untrack(content);
        return content;
      },
      // The first error: cleaning up what failed may fail too.
      (error) => setFailure((first) => first ?? { error }),
    );
  });
}
