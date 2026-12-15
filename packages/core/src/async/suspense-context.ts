import { createContext, type Accessor } from '@brishstack/signals';

/** What the parts under a `<Suspense>` know about it. */
export interface Boundary {
  /** A resource read under this boundary has no value yet: the returned function says it has, or is no longer read. */
  wait(): () => void;
  /** True while what is under this boundary is not on the page: it, or a boundary around it, is waiting. */
  suspended: Accessor<boolean>;
}

export const BoundaryContext = createContext<Boundary | undefined>(undefined);
