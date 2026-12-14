import { untrack } from '../reactive/signal.js';
import type { Component, Renderable } from '../types.js';

/**
 * Call a component untracked: what its body reads does not subscribe the computation that creates it,
 * so a `Show` or a `Match` does not create it again. Compiled code calls every component through this.
 */
export function createComponent<P>(component: Component<P>, props: P): Renderable {
  return untrack(() => component(props));
}
