/** An asynchronous action that knows whether it is running and how it last failed. */
import { signal, type Accessor } from '@brishstack/signals';

export interface AsyncAction<A extends unknown[], R> {
  (...args: A): Promise<R>;
  /** True while any call is running. */
  pending: Accessor<boolean>;
  /** Why the latest call failed; undefined while it runs and when it succeeded. */
  error: Accessor<unknown>;
}

export function asyncAction<A extends unknown[], R>(fn: (...args: A) => R | PromiseLike<R>): AsyncAction<A, R> {
  const [running, setRunning] = signal(0);
  const [error, setError] = signal<unknown>(undefined);
  let latest = 0;

  const run = async (...args: A): Promise<R> => {
    const call = ++latest;
    // Updaters read without subscribing, so a caller inside an effect does not depend on these.
    setRunning((n) => n + 1);
    setError(() => undefined);
    try {
      return await fn(...args);
    } catch (failure) {
      // An earlier call that fails late says nothing about the latest one.
      if (call === latest) setError(() => failure);
      throw failure;
    } finally {
      setRunning((n) => n - 1);
    }
  };
  return Object.assign(run, { pending: () => running() > 0, error });
}
