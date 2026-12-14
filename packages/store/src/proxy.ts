import { createSourceNode, isTracking, readSource, writeSource } from '@brishstack/signals/internal';
import type { SourceNode } from '@brishstack/signals/internal';
import { $TRACK } from '@brishstack/signals/internal';

/**
 * The store's proxy layer and its internal surface (not public API): `store.ts`
 * builds the setter on it, and `produce`/`reconcile` write through `setProperty`.
 *
 * Invariant: a store's raw object graph contains no proxies. Every value that
 * enters a store goes through `unwrap` first (in `store()` and in every write), so
 * `unwrap(proxy)` is a constant-time lookup.
 *
 * Tracking: each raw object gets, lazily, a dictionary of per-property tracking
 * nodes plus one `KEYS` node for `ownKeys` (iteration, `Object.keys`, spread),
 * and, for arrays, one `$TRACK` node notified by every change to the array (what
 * `mapArray`/`indexArray` subscribe to, instead of one node per index).
 * A node is created only on a read made while a computation is tracking; reads
 * outside one allocate nothing. Nodes are created and read, never written, during
 * a read, so a computation's run never writes a source.
 *
 * The nodes are bare engine source nodes rather than `signal()`s: one object per
 * node instead of a node plus two closures, and no updater ambiguity. A node holds
 * no value (`undefined`, `equals: false`); the value always lives in the raw
 * object, so function-valued properties need no special care, and a write compares
 * raw values with `Object.is` itself before notifying the node.
 */

/** A store's raw (unproxied) object or array. */
export type Raw = Record<PropertyKey, unknown>;

type Nodes = Record<PropertyKey, SourceNode<undefined> | undefined>;

/** Reading this key from a store proxy returns its raw target. */
export const $RAW: unique symbol = Symbol('brishstack.store.raw');
/** The key of the per-object `ownKeys` node in a node dictionary (never a real property). */
const KEYS: unique symbol = Symbol('brishstack.store.keys');

const hasOwn = Object.hasOwn;
const getPrototypeOf = Object.getPrototypeOf;
const ObjectPrototype = Object.prototype;
const ArrayPrototype = Array.prototype;
const FunctionPrototype = Function.prototype;

/** `Object.prototype`, `Array.prototype` or `Function.prototype`: never wrapped, stored or written into. */
export function isBuiltinPrototype(value: unknown): boolean {
  return value === ObjectPrototype || value === ArrayPrototype || value === FunctionPrototype;
}

function readOnly(): never {
  throw new TypeError('A store is read-only: change it with its setter');
}

/**
 * One handler per proxied raw object. Traps are prototype methods, so `this` is
 * the handler and the node dictionary is reached without a map lookup.
 */
class StoreHandler implements ProxyHandler<Raw> {
  /** Created on the first tracked read. */
  nodes: Nodes | null = null;
  proxy: Raw = null as unknown as Raw;

  get(target: Raw, key: PropertyKey, receiver: unknown): unknown {
    if (key === $RAW) return target;
    // `$TRACK` (read by mapArray/indexArray) subscribes to every in-place change of an array.
    if (key === $TRACK) {
      if (isTracking()) readSource(nodeFor(this, $TRACK));
      return undefined;
    }
    // `receiver` (the proxy) is `this` for getters on the raw object, so their reads track.
    const value: unknown = Reflect.get(target, key, receiver);
    // Inherited array methods (`map`, `push`, ...) are not tracked. Everything else is,
    // including inherited names on objects (`toString`): an own key may shadow them later.
    if (isTracking() && (typeof value !== 'function' || !Array.isArray(target) || hasOwn(target, key))) {
      readSource(nodeFor(this, key));
    }
    return typeof value === 'object' && value !== null ? wrap(value) : value;
  }

  has(target: Raw, key: PropertyKey): boolean {
    if (key === $RAW) return true;
    if (isTracking()) readSource(nodeFor(this, key));
    return key in target;
  }

  ownKeys(target: Raw): (string | symbol)[] {
    if (isTracking()) readSource(nodeFor(this, KEYS));
    return Reflect.ownKeys(target);
  }

  set(): boolean {
    return readOnly();
  }

  deleteProperty(): boolean {
    return readOnly();
  }

  defineProperty(): boolean {
    return readOnly();
  }
}

/** Raw object → its handler (holding the cached proxy and the tracking nodes). */
const handlers = new WeakMap<object, StoreHandler>();

function nodeFor(handler: StoreHandler, key: PropertyKey): SourceNode<undefined> {
  const nodes = (handler.nodes ??= Object.create(null) as Nodes);
  return (nodes[key] ??= createSourceNode(undefined, false));
}

function notify(nodes: Nodes, key: PropertyKey): void {
  const node = nodes[key];
  if (node !== undefined) writeSource(node, undefined);
}

/** A plain object (prototype `Object.prototype` or `null`) or an array; never a built-in prototype itself. */
export function isPlain(value: unknown): value is Raw {
  if (typeof value !== 'object' || value === null || value === ObjectPrototype || value === ArrayPrototype) {
    return false;
  }
  const proto: unknown = getPrototypeOf(value);
  return proto === ObjectPrototype || proto === null || proto === ArrayPrototype;
}

/**
 * `raw[key] = value`, except that `__proto__` becomes an own data property (as
 * `JSON.parse` makes it) instead of changing the prototype.
 */
function assign(raw: Raw, key: PropertyKey, value: unknown): void {
  if (key === '__proto__' && !hasOwn(raw, key)) {
    Object.defineProperty(raw, key, { value, writable: true, enumerable: true, configurable: true });
  } else {
    raw[key] = value;
  }
}

/** The value of `raw`'s own property `key`; undefined for missing or inherited keys. */
export function ownValue(raw: Raw, key: PropertyKey): unknown {
  return hasOwn(raw, key) ? raw[key] : undefined;
}

/** Only plain objects and arrays that are not frozen are wrapped; everything else stays raw and untracked. */
export function isWrappable(value: unknown): value is Raw {
  return isPlain(value) && !Object.isFrozen(value);
}

/** The store proxy for `value` (one per raw object), or `value` itself when it is not wrappable. */
export function wrap<T>(value: T): T {
  const handler = handlers.get(value as object);
  if (handler !== undefined) return handler.proxy as T;
  if (!isWrappable(value)) return value;
  const created = new StoreHandler();
  created.proxy = new Proxy(value, created);
  handlers.set(value, created);
  return created.proxy as T;
}

/** The raw target of a store proxy, or undefined for any other value. */
export function rawOf(value: unknown): Raw | undefined {
  return typeof value === 'object' && value !== null ? (value as { [$RAW]?: Raw })[$RAW] : undefined;
}

/**
 * Write the own property `raw[key] = value` and notify what changed. `value`
 * must already be unwrapped. `undefined` deletes the key. An own value equal to
 * `value` (`Object.is`) does nothing; inherited values (`toString`) count as absent.
 * Call inside `runUpdates` to notify once for several writes.
 */
export function setProperty(raw: Raw, key: PropertyKey, value: unknown): void {
  // One primitive key for every step below (`assign` compares it with '__proto__').
  if (typeof key !== 'symbol' && typeof key !== 'string') key = String(key);
  if (isBuiltinPrototype(value)) throw new TypeError('A built-in prototype cannot be stored in a store');
  const had = hasOwn(raw, key);
  const nodes = handlers.get(raw)?.nodes ?? null;
  if (value === undefined) {
    if (!had) return;
    delete raw[key];
    if (nodes !== null) {
      notify(nodes, key);
      notify(nodes, KEYS);
      if (Array.isArray(raw)) notify(nodes, $TRACK);
    }
    return;
  }
  if (had && Object.is(raw[key], value)) return;
  if (nodes === null) {
    assign(raw, key, value);
    return;
  }
  const isArray = Array.isArray(raw);
  const oldLength = isArray ? raw.length : 0;
  assign(raw, key, value);
  notify(nodes, key);
  if (!had) notify(nodes, KEYS);
  if (isArray) {
    notify(nodes, $TRACK);
    const newLength = raw.length;
    if (newLength === oldLength) return;
    if (key !== 'length') notify(nodes, 'length');
    else if (newLength < oldLength) {
      for (let i = newLength; i < oldLength; i++) notify(nodes, i);
      notify(nodes, KEYS);
    }
  }
}

/** Number of tracking nodes created for a raw object (test-only diagnostics). */
export function trackedNodeCount(raw: object): number {
  const nodes = handlers.get(raw)?.nodes;
  return nodes ? Reflect.ownKeys(nodes).length : 0;
}

/**
 * The raw data behind `value`: a store proxy gives its raw target; a plain
 * object or array has any nested proxies replaced by their raw targets in place
 * (cycle-safe, getters are not invoked); anything else is returned unchanged.
 * A frozen object or array cannot be edited, so it is only read: if it holds
 * proxies, a frozen copy with them replaced is returned in its place (a cycle
 * leading back into a frozen value that was copied keeps pointing at the original).
 */
export function unwrap<T>(value: T): T {
  const raw = rawOf(value);
  if (raw !== undefined) return raw as T;
  return isPlain(value) ? (unwrapPlain(value, new Map()) as T) : value;
}

function unwrapChild(value: unknown, visited: Map<object, Raw>): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const raw = rawOf(value);
  if (raw !== undefined) return raw;
  return isPlain(value) ? unwrapPlain(value, visited) : value;
}

function unwrapPlain(item: Raw, visited: Map<object, Raw>): Raw {
  const seen = visited.get(item);
  if (seen !== undefined) return seen;
  visited.set(item, item);
  const frozen = Object.isFrozen(item);
  if (Array.isArray(item)) {
    let out: unknown[] | null = frozen ? null : item;
    for (let i = 0; i < item.length; i++) {
      const v: unknown = item[i];
      const u = unwrapChild(v, visited);
      if (u === v) continue;
      out ??= item.slice();
      out[i] = u;
    }
    if (out === null || out === item) return item;
    const copy = Object.freeze(out) as unknown as Raw;
    visited.set(item, copy);
    return copy;
  }
  const descriptors = Object.getOwnPropertyDescriptors(item);
  let changed = false;
  for (const key of Reflect.ownKeys(descriptors)) {
    // An accessor's descriptor has no `value`, so getters are never invoked.
    const descriptor = descriptors[key as string]!;
    const v: unknown = descriptor.value;
    const u = unwrapChild(v, visited);
    if (u === v) continue;
    if (frozen) {
      descriptor.value = u;
      changed = true;
    } else {
      // An own key, so even `__proto__` assigns its data property here.
      item[key] = u;
    }
  }
  if (!changed) return item;
  const copy = Object.freeze(Object.create(getPrototypeOf(item) as object | null, descriptors) as Raw);
  visited.set(item, copy);
  return copy;
}
