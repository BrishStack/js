/**
 * A store per request, or per part of a page, instead of one in a module: on a server, a module
 * level store would be shared by every visitor.
 */
import { createContext, createRoot, useContext } from '@brishstack/signals';

export interface StoreScope<S, Seed> {
  /** Run `fn` with a new store, which `use()` finds in everything `fn` creates. */
  provide<R>(fn: (store: S, dispose: () => void) => R, seed: Seed): R;
  /** The store of the surrounding `provide`. Call it while setting up, not in an event handler. */
  use(): S;
}

export function createStoreScope<S, Seed = void>(create: (seed: Seed) => S): StoreScope<S, Seed> {
  const context = createContext<{ store: S } | undefined>(undefined);
  return {
    provide<R>(fn: (store: S, dispose: () => void) => R, seed: Seed): R {
      return createRoot((dispose) => {
        const store = create(seed);
        return context.Provider({
          value: { store },
          // A getter, so that `fn` runs inside the provider.
          get children() {
            return fn(store, dispose);
          },
        }) as R;
      });
    },
    use() {
      const found = useContext(context);
      if (!found) throw new Error('@brishstack/store: use() needs a surrounding provide()');
      return found.store;
    },
  };
}
