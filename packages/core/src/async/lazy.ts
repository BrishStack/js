import { memo, untrack } from '@brishstack/signals';
import { createComponent } from '../component.js';
import type { Component, Renderable } from '../types.js';
import { resource } from './resource.js';

export type LazyComponent<P> = Component<P> & {
  /** Start loading before the component is needed. */
  preload(): Promise<Component<P>>;
};

/** A component whose code is loaded when it is first used. It suspends and fails like a resource. */
export function lazy<P>(load: () => PromiseLike<{ default: Component<P> }>): LazyComponent<P> {
  let loaded: Component<P> | undefined;
  let loading: Promise<Component<P>> | undefined;
  const preload = () => {
    loading ??= Promise.resolve(load()).then(
      (module) => {
        if (typeof module?.default !== 'function') {
          loading = undefined;
          throw new TypeError('@brishstack/js: lazy() needs a module with a default export that is a component');
        }
        loaded = module.default;
        return loaded;
      },
      (error) => {
        // Try again the next time it is used.
        loading = undefined;
        throw error;
      },
    );
    // `preload()` may be called and left: whoever renders the component hears of the failure.
    loading.catch(() => {});
    return loading;
  };

  const Lazy = ((props: P): Renderable => {
    if (loaded) return createComponent(loaded, props);
    const [component] = resource(preload);
    return memo(() => {
      const found = component();
      return found ? untrack(() => found(props)) : undefined;
    });
  }) as LazyComponent<P>;
  Lazy.preload = preload;
  return Lazy;
}
