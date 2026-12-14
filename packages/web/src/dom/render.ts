import { createRoot } from '@brishstack/signals';
import { insert } from './insert.js';
import type { Renderable } from '@brishstack/js';

/**
 * Mount what `code` returns at the end of `container`, in a new root. `code` runs once, untracked
 * (accessors in what it returns stay live). Returns `dispose`: it stops every effect of the root
 * and empties the container; calling it again does nothing more.
 */
export function render(code: () => Renderable, container: Element): () => void {
  let disposeRoot!: () => void;
  const dispose = () => {
    disposeRoot();
    container.textContent = '';
  };
  createRoot((d) => {
    disposeRoot = d;
    insert(container, code());
  });
  return dispose;
}
