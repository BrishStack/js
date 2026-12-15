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
      return untrack(() => {
        const { fallback } = props;
        return typeof fallback === 'function' && fallback.length
          ? (fallback as (error: unknown, reset: () => void) => Renderable)(failed.error, reset)
          : (fallback as Renderable);
      });
    }
    return catchError(
      () => {
        const content = live(() => props.children);
        // Read now, so that an error while creating them is caught here.
        untrack(content);
        return content;
      },
      (error) => setFailure(() => ({ error })),
    );
  });
}
