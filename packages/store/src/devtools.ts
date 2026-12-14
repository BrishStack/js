/**
 * A log of every action of a store, with the state after each, and a way back to any of them.
 * Middleware for one `defineStore`; the log is reactive, so a panel can render it. Each entry holds
 * a copy of the whole state: use it while developing.
 */
import { onMount, signal, type Accessor } from '@brishstack/signals';
import { copy } from './clone.js';
import type { ActionCall, Middleware } from './define.js';
import { unwrap } from './proxy.js';
import { reconcile } from './reconcile.js';
import type { SetStoreFunction } from './store.js';

export interface DevtoolsEntry {
  /** The action, or `@init` for the state the store started with. */
  name: string;
  args: readonly unknown[];
  state: unknown;
  /** `Date.now()` when it was logged. */
  at: number;
}

export interface Devtools extends Middleware {
  /** Oldest first. */
  history: Accessor<readonly DevtoolsEntry[]>;
  /** Put the store back into the state of `history()[index]`. Nothing is logged for it. */
  jump(index: number): void;
}

export interface DevtoolsOptions {
  /** How many entries to keep (default 100). */
  limit?: number;
}

export function devtools({ limit = 100 }: DevtoolsOptions = {}): Devtools {
  if (!(limit >= 1)) throw new RangeError('devtools keeps at least one entry');
  const [history, setHistory] = signal<readonly DevtoolsEntry[]>([]);
  let store: { state: object; set: SetStoreFunction<object> } | undefined;
  let started = false;

  const record = (name: string, args: readonly unknown[]) => {
    const entry = { name, args, state: copy(unwrap(store!.state)), at: Date.now() };
    setHistory((entries) => [...entries, entry].slice(-limit));
  };

  // The first entry is taken once every middleware has had its `init`: one listed later may still
  // change the state, as `persisted` does.
  const start = () => {
    if (!started) record('@init', []);
    started = true;
  };

  return {
    history,
    init(made) {
      if (store) throw new TypeError('devtools() logs one store: make another for this one');
      store = made;
      onMount(start);
    },
    action({ name, args }: ActionCall<object>, next) {
      start();
      let result: unknown;
      try {
        result = next();
        return result;
      } finally {
        record(name, args);
        // An asynchronous action changes state later: log what it has done when it is over.
        const later = result as PromiseLike<unknown> | undefined;
        if (typeof later?.then === 'function') {
          const settled = () => record(name, args);
          later.then(settled, settled);
        }
      }
    },
    jump(index) {
      const entry = history()[index];
      if (!entry) throw new RangeError(`devtools has no entry ${index}`);
      store!.set(reconcile(copy(entry.state as object)));
    },
  };
}
