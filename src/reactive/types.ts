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
  Provider: (props: { value: T; children?: unknown }) => unknown;
}
