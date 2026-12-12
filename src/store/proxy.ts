import { createSourceNode, isTracking, readSource, writeSource, type SourceNode } from '../reactive/graph.js';

/**
 * The store's proxy layer and its internal surface (not public API): `store.ts`
 * builds the setter on it, and `produce`/`reconcile` write through `setProperty`.
 *
 * Invariant: a store's raw object graph contains no proxies. Every value that
 * enters a store goes through `unwrap` first (in `store()` and in every write), so
 * `unwrap(proxy)` is a constant-time lookup.
 *
 * Tracking: each raw object gets, lazily, a dictionary of per-property tracking
 * nodes plus one `KEYS` node for `ownKeys` (iteration, `Object.keys`, spread).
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
    // `receiver` (the proxy) is `this` for getters on the raw object, so their reads track.
    const value: unknown = Reflect.get(target, key, receiver);
    // Inherited methods (`map`, `push`, ...) are not tracked.
    if (isTracking() && (typeof value !== 'function' || hasOwn(target, key))) {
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

/** A plain object (prototype `Object.prototype` or `null`) or an array. */
export function isPlain(value: unknown): value is Raw {
  if (typeof value !== 'object' || value === null) return false;
  const proto: unknown = getPrototypeOf(value);
  return proto === ObjectPrototype || proto === null || proto === ArrayPrototype;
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
  return typeof value === 'object' && value !== null ? ((value as { [$RAW]?: Raw })[$RAW]) : undefined;
}

/**
 * Write `raw[key] = value` and notify what changed. `value` must already be
 * unwrapped. `undefined` deletes the key. An equal value (`Object.is`) does
 * nothing. Call inside `runUpdates` to notify once for several writes.
 */
export function setProperty(raw: Raw, key: PropertyKey, value: unknown): void {
  const prev = raw[key];
  const nodes = handlers.get(raw)?.nodes ?? null;
  if (value === undefined) {
    if (!hasOwn(raw, key)) return;
    delete raw[key];
    if (nodes !== null) {
      notify(nodes, key);
      notify(nodes, KEYS);
    }
    return;
  }
  if (Object.is(prev, value)) return;
  if (nodes === null) {
    raw[key] = value;
    return;
  }
  const had = prev !== undefined || hasOwn(raw, key);
  const isArray = Array.isArray(raw);
  const oldLength = isArray ? raw.length : 0;
  raw[key] = value;
  notify(nodes, key);
  if (!had) notify(nodes, KEYS);
  if (isArray) {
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
 */
export function unwrap<T>(value: T): T {
  const raw = rawOf(value);
  if (raw !== undefined) return raw as T;
  if (isWrappable(value)) unwrapInPlace(value, new Set());
  return value;
}

function unwrapInPlace(item: Raw, visited: Set<object>): void {
  if (visited.has(item)) return;
  visited.add(item);
  if (Array.isArray(item)) {
    for (let i = 0; i < item.length; i++) {
      const v: unknown = item[i];
      if (typeof v !== 'object' || v === null) continue;
      const raw = rawOf(v);
      if (raw !== undefined) item[i] = raw;
      else if (isWrappable(v)) unwrapInPlace(v, visited);
    }
    return;
  }
  const descriptors = Object.getOwnPropertyDescriptors(item);
  for (const key of Reflect.ownKeys(descriptors)) {
    // An accessor's descriptor has no `value`, so getters are never invoked.
    const v: unknown = descriptors[key as string]!.value;
    if (typeof v !== 'object' || v === null) continue;
    const raw = rawOf(v);
    if (raw !== undefined) item[key] = raw;
    else if (isWrappable(v)) unwrapInPlace(v, visited);
  }
}
