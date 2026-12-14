/**
 * Keeps a store in storage: restored once, when `persist` is called, and saved after each change.
 * Storage that fails (blocked, full, damaged data) never stops the app: it is reported instead.
 */
import { effect, untrack } from '@brishstack/signals';
import type { Middleware } from './define.js';
import { isPlain, unwrap, type Raw } from './proxy.js';
import type { SetStoreFunction } from './store.js';

/** What `persist` needs of a storage: `localStorage` and `sessionStorage` are two. */
export interface PersistStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface PersistOptions {
  key: string;
  /** The storage, or a function returning it, for one whose very access can throw. */
  storage: PersistStorage | (() => PersistStorage);
  /** The version of the saved shape (default 0). Raise it when the shape changes. */
  version?: number;
  /** Turn data saved by another version into the current shape. Without it, such data is ignored. */
  migrate?: (data: unknown, version: number) => unknown;
  /** Return false to ignore saved data of the wrong shape. */
  validate?: (data: unknown) => boolean;
  /** Told of every failure (default: a console warning). */
  onError?: (error: unknown, phase: 'load' | 'save' | 'clear') => void;
}

export interface Persisted {
  /** Stop saving. */
  stop(): void;
  /** Remove what was saved. The next change saves again. */
  clear(): void;
}

const warn: NonNullable<PersistOptions['onError']> = (error, phase) =>
  console.warn(`@brishstack/store: persist could not ${phase}`, error);

/**
 * `saved`, with what `initial` has and it does not: a field added to the app since the data was saved
 * keeps its initial value. Objects are filled key by key; a list is taken as saved.
 */
function fill(initial: unknown, saved: unknown): unknown {
  if (!isPlain(initial) || !isPlain(saved)) return saved;
  // An object where the app now has a list, or the other way round, is out of date.
  if (Array.isArray(initial) !== Array.isArray(saved)) return initial;
  if (Array.isArray(saved)) return saved;
  const result: Raw = { ...saved };
  for (const name of Object.keys(initial)) {
    result[name] = Object.hasOwn(saved, name)
      ? fill((initial as Raw)[name], (saved as Raw)[name])
      : (initial as Raw)[name];
  }
  return result;
}

/** `persist` for a store made with `defineStore`, whose setter is not exposed. */
export function persisted(options: PersistOptions): Middleware & Persisted {
  let saving: Persisted | undefined;
  return {
    init({ state, set }) {
      if (saving) throw new TypeError('persisted() saves one store: make another for this one');
      saving = persist(state, set, options);
    },
    stop: () => saving?.stop(),
    clear: () => saving?.clear(),
  };
}

export function persist<T extends object>(state: T, setState: SetStoreFunction<T>, options: PersistOptions): Persisted {
  const { key, version = 0, migrate, validate, onError = warn } = options;
  const storage = () => (typeof options.storage === 'function' ? options.storage() : options.storage);

  try {
    const text = storage().getItem(key);
    if (text !== null) {
      const saved = JSON.parse(text) as { v?: unknown; data?: unknown };
      if (typeof saved?.v !== 'number') throw new TypeError(`"${key}" does not hold saved state`);
      let { data } = saved;
      if (saved.v !== version) {
        if (!migrate) throw new TypeError(`"${key}" was saved by version ${saved.v}, not ${version}`);
        data = migrate(data, saved.v);
      }
      if (!isPlain(data) || Array.isArray(data) !== Array.isArray(state) || validate?.(data) === false) {
        throw new TypeError(`"${key}" holds data of the wrong shape`);
      }
      setState(fill(unwrap(state), data) as never);
    }
  } catch (error) {
    onError(error, 'load');
  }

  // Reads every property, so an effect that calls it runs on any change.
  const serialize = (): string | undefined => {
    try {
      return JSON.stringify({ v: version, data: state });
    } catch (error) {
      onError(error, 'save');
      return undefined;
    }
  };
  // What is in place now. Compared, not skipped on the first run: that run may come after a change.
  let last = untrack(serialize);
  const stop = effect(() => {
    const next = serialize();
    if (next === undefined || next === last) return;
    try {
      untrack(() => storage().setItem(key, next));
      last = next;
    } catch (error) {
      onError(error, 'save');
    }
  });

  return {
    stop,
    clear() {
      try {
        const target = storage();
        if (!target.removeItem) throw new TypeError('This storage has no removeItem');
        target.removeItem(key);
      } catch (error) {
        onError(error, 'clear');
      }
    },
  };
}
