import { createRoot } from '@brishstack/signals';
import { insert } from './insert.js';
import type { Renderable } from '@brishstack/js';

/** The numbers of the roots on the page now. The first has none in its ids: those of the server have none either. */
const roots = new Set<number>();

/**
 * Mount what `code` returns at the end of `container`, in a new root. `code` runs once, untracked
 * (accessors in what it returns stay live). Returns `dispose`: it stops every effect of the root
 * and empties the container; calling it again does nothing more.
 */
export function render(code: () => Renderable, container: Element): () => void {
  let disposeRoot!: () => void;
  let own = 0;
  while (roots.has(own)) own++;
  roots.add(own);
  const dispose = () => {
    // Once: the number may be of another root by then.
    roots.delete(own);
    own = -1;
    disposeRoot();
    container.textContent = '';
  };
  try {
    createRoot(
      (d) => {
        disposeRoot = d;
        insert(container, code());
      },
      { prefix: own ? `bs${own}-` : 'bs-' },
    );
  } catch (error) {
    roots.delete(own);
    throw error;
  }
  return dispose;
}
