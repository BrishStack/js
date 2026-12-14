/**
 * A store defined with its actions: what changes state is named and kept together, and nothing
 * else can write. Derived values are memos.
 */
import { batch, createRoot, memo, untrack, type Accessor } from '@brishstack/signals';
import { isPlain, type Raw } from './proxy.js';
import { reconcile } from './reconcile.js';
import { store, type SetStoreFunction } from './store.js';

type Action = (...args: never[]) => unknown;
type Actions = Record<string, Action>;
type Derived = Record<string, () => unknown>;

export type DefinedStore<T, A, D extends Derived> = A & {
  readonly [K in keyof D]: Accessor<ReturnType<D[K]>>;
} & {
  /** The state: read it anywhere, change it through the actions. */
  readonly state: T;
  /** Return to the initial state. */
  reset(): void;
};

/** One call of an action, as middleware sees it. */
export interface ActionCall<T extends object> {
  name: string;
  args: readonly unknown[];
  state: T;
  set: SetStoreFunction<T>;
}

/** Code that runs around every action: logging, undo, saving. */
// biome-ignore lint/suspicious/noExplicitAny: a middleware for any store must accept every state type.
export interface Middleware<T extends object = any> {
  /** Called once, when the store is defined. */
  init?(store: { state: T; set: SetStoreFunction<T> }): void;
  /** Called in place of the action: `next()` runs it, or the next middleware, and returns its result. */
  action?(call: ActionCall<T>, next: () => unknown): unknown;
}

export interface DefineOptions<T extends object, D> {
  /** Values computed from the state, each cached and updated when what it read changes. */
  derived?: (state: T) => D;
  /** Run around every action, the first one outermost. */
  middleware?: readonly Middleware<T>[];
}

// biome-ignore lint/complexity/noBannedTypes: `{}` is "no derived values".
export function defineStore<T extends object, A extends Actions, D extends Derived = {}>(
  initial: T,
  actions: (set: SetStoreFunction<T>, state: T) => A,
  options: DefineOptions<T, D> = {},
): DefinedStore<T, A, D> {
  // A root of its own: the memos have an owner even when this is called outside any component,
  // and are disposed with the owner when there is one.
  return createRoot(() => {
    // Kept apart from the store, which writes into the object it is given.
    const pristine = copy(initial);
    const [state, set] = store(copy(pristine));
    const result: Record<string, unknown> = { state };
    const add = (name: string, value: unknown) => {
      if (Object.hasOwn(result, name)) throw new TypeError(`defineStore: the name "${name}" is already taken`);
      result[name] = value;
    };
    for (const [name, derive] of Object.entries(options.derived?.(state) ?? {})) add(name, memo(derive));
    const { middleware = [] } = options;
    for (const each of middleware) each.init?.({ state, set });
    // `reconcile` changes only what differs, and drops what was added since.
    const reset = () => set(reconcile(copy(pristine)));
    for (const [name, action] of [...Object.entries(actions(set, state)), ['reset', reset] as const]) {
      // Batched, so one action notifies once; untracked, so calling it subscribes the caller to nothing.
      const call = (args: never[], i: number): unknown => {
        const each = middleware[i];
        if (each === undefined) return (action as Action)(...args);
        if (!each.action) return call(args, i + 1);
        return each.action({ name, args, state, set }, () => call(args, i + 1));
      };
      const run = (...args: never[]) => batch(() => untrack(() => call(args, 0)));
      add(name, Object.assign(run, action as Action));
    }
    return result as DefinedStore<T, A, D>;
  });
}

/** Copies plain objects and arrays, the data a store tracks; anything else is shared. */
function copy<T>(value: T, seen = new Map<object, unknown>()): T {
  if (!isPlain(value)) return value;
  let result = seen.get(value) as Raw | undefined;
  if (result === undefined) {
    result = (Array.isArray(value) ? new Array(value.length) : Object.create(Object.getPrototypeOf(value))) as Raw;
    seen.set(value, result);
    for (const key of Object.keys(value)) {
      Object.defineProperty(result, key, {
        value: copy((value as Raw)[key], seen),
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return result as T;
}
