import { runUpdates } from '@brishstack/signals/internal';
import { $RAW, isBuiltinPrototype, isWrappable, rawOf, setProperty, unwrap, type Raw } from './proxy.js';

const hasOwn = Object.hasOwn;

const NOT_A_PROXY = 'produce(fn) is passed to setState: it cannot write through a store proxy or draft';

type Drafts = Map<Raw, { proxy: Raw; revoke: () => void }>;

function unsupported(what: string): never {
  throw new TypeError(`A produce draft does not support ${what}: assign or delete properties instead`);
}

/**
 * The draft over one raw object of a store. Reads return the raw values (nested
 * plain objects and arrays as drafts, untracked); writes and deletes go through
 * `setProperty`, the store setter's own write primitive (unwrapping the value,
 * notifying what changed, keeping `__proto__` an own key).
 */
class DraftHandler implements ProxyHandler<Raw> {
  constructor(private readonly drafts: Drafts) {}

  get(target: Raw, key: PropertyKey, receiver: unknown): unknown {
    if (key === $RAW) return target;
    // Inherited `__proto__` and `constructor` lead to the global prototypes (`draft[k1][k2] = v`
    // with keys from data): they read as undefined. Own keys of those names are ordinary data.
    // Array methods still work: species creation treats an undefined constructor as `Array`.
    if ((key === '__proto__' || key === 'constructor') && !hasOwn(target, key)) return undefined;
    const value: unknown = Reflect.get(target, key, receiver);
    if (isBuiltinPrototype(value)) return undefined;
    return isWrappable(value) ? draftOf(value, this.drafts) : value;
  }

  set(target: Raw, key: PropertyKey, value: unknown): boolean {
    setProperty(target, key, unwrap(value));
    return true;
  }

  deleteProperty(target: Raw, key: PropertyKey): boolean {
    setProperty(target, key, undefined);
    return true;
  }

  defineProperty(): boolean {
    return unsupported('defineProperty');
  }

  setPrototypeOf(): boolean {
    return unsupported('setPrototypeOf');
  }

  preventExtensions(): boolean {
    return unsupported('freezing, sealing or preventExtensions');
  }
}

function draftOf(raw: Raw, drafts: Drafts): Raw {
  let entry = drafts.get(raw);
  if (entry === undefined) {
    entry = Proxy.revocable(raw, new DraftHandler(drafts));
    drafts.set(raw, entry);
  }
  return entry.proxy;
}

/**
 * Mutate a store with ordinary JavaScript: `setState(produce((draft) => { ... }))`,
 * or at a path, `setState('todos', produce((todos) => { todos.push(todo); }))`.
 *
 * The draft writes through to the real store as it goes (reads see earlier writes),
 * all in one batch, so each affected reader runs once. Writes use the setter's rules:
 * assigning `undefined` or `delete` removes a key, store proxies and drafts inside
 * assigned values are unwrapped, a `__proto__` key is an own property. Array methods
 * (`push`, `splice`, `sort`, ...) and `length` writes work. Frozen values in the store
 * are not drafted (they are returned as is and cannot be written).
 *
 * If `fn` throws, the writes it already made stay applied and are flushed, as with
 * several writes in a `batch`; the error propagates.
 *
 * The draft is only valid while `fn` runs: it is revoked when `fn` returns or throws,
 * so a retained draft throws a `TypeError` on any use instead of writing to the store.
 * The function returns the state it was given, so `setState` merges nothing more.
 * It must be given the setter's raw state: a store proxy (or a draft) is refused with
 * a `TypeError`, so read-only access to a store cannot be turned into a write.
 */
export function produce<T>(fn: (draft: T) => void): (state: T) => T {
  return (state) => {
    // The setter passes raw objects; a store proxy is read-only, so writing through one is refused.
    if (rawOf(state) !== undefined) throw new TypeError(NOT_A_PROXY);
    const raw = state as Raw;
    if (!isWrappable(raw)) throw new TypeError('produce needs a plain object or array that is not frozen');
    const drafts: Drafts = new Map();
    try {
      runUpdates(() => fn(draftOf(raw, drafts) as T));
    } finally {
      for (const entry of drafts.values()) entry.revoke();
    }
    return state;
  };
}
