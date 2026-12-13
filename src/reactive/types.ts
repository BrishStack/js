import type { Renderable } from '../web/types.js';

export type Accessor<T> = () => T;

export type Setter<T> = (next: T | ((prev: T) => T)) => T;

export type Signal<T> = [Accessor<T>, Setter<T>];

/** Public handle to an ownership scope. Internals live in `core/types.ts`. */
export interface Owner {
  parent: Owner | null;
  name?: string;
}

export interface Context<T> {
  id: symbol;
  defaultValue: T;
  /** A component, `<Theme.Provider value={…}>`: its children read `value` through `useContext`. */
  Provider: (props: { value: T; children?: unknown }) => Renderable;
}
