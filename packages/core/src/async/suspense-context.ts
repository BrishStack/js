import { createContext } from '@brishstack/signals';

/** What a resource tells the `<Suspense>` above its reader. */
export interface Boundary {
  /** A resource read under this boundary has no value yet: the returned function says it has. */
  wait(): () => void;
}

export const BoundaryContext = createContext<Boundary | undefined>(undefined);
