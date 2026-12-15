import { type Accessor, effect, onCleanup, signal, untrack } from '@brishstack/js';

/** `source`, but only once it has stopped changing for `delay` ms. */
export function debounced<T>(source: Accessor<T>, delay: number): Accessor<T> {
  const [value, setValue] = signal(untrack(source));
  effect(() => {
    const next = source();
    const timer = setTimeout(() => setValue(() => next), delay);
    onCleanup(() => clearTimeout(timer));
  });
  return value;
}
