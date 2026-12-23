import { createComputationNode, getOwnerNode } from '@brishstack/signals/internal';
import type { OwnerNode } from '@brishstack/signals/internal';
import { memo, untrack } from '@brishstack/signals';
import type { Renderable } from '@brishstack/js';

const isArray = Array.isArray;

/**
 * One insertion point: what it last rendered into `parent`, before `marker`.
 * `current` is null (nothing), one node, or a non-empty array of nodes in DOM order.
 * `text` is true when `current` is a Text node this slot created, so a new string can be
 * written into it instead of replacing it (a Text node passed in by the caller is never edited).
 */
interface Slot {
  parent: Node;
  marker: Node | null;
  current: Node | Node[] | null;
  text: boolean;
}

/**
 * Render `value` into `parent`, before `marker` (or at the end when there is no marker).
 * A function is an accessor: it runs in a render effect and the DOM follows its value; nested
 * functions (in arrays, or returned by an accessor) are read inside that effect too.
 * Without a marker the insert owns only the nodes it put in `parent`; siblings are left alone,
 * and a live insert keeps an empty Text node in its place while it renders nothing.
 * The nodes an insert put in `parent` belong to it: code outside must not move or remove them,
 * or a later update may throw (`NotFoundError`) when it uses them as reference nodes. If outside
 * code removes the insert's text node (or its empty placeholder), later text is written into that
 * detached node and silently does not show.
 */
export function insert(parent: Node, value: Renderable, marker?: Node | null): void {
  const slot: Slot = { parent, marker: marker ?? null, current: null, text: false };
  if (typeof value === 'function') {
    createComputationNode(() => run(slot, value as () => Renderable), true);
  } else if (isArray(value) && hasAccessor(value)) {
    const live = isolate(value);
    createComputationNode(() => update(slot, live, getOwnerNode()), true);
  } else {
    update(slot, value, null);
  }
}

const isLive = (value: unknown): boolean =>
  typeof value === 'function' || (isArray(value) && hasAccessor(value as Renderable[]));

/**
 * `value` with every accessor in it made a memo, so reading it again gives what it made instead of
 * making it again: otherwise the effect that reads a component's `<Show />` would create the
 * component anew each time it changed, losing its state.
 */
function isolate(value: Renderable): Renderable {
  if (typeof value === 'function') return memo(() => isolate((value as () => Renderable)()));
  return isArray(value) && hasAccessor(value) ? value.map(isolate) : value;
}

/**
 * The body of an insert's render effect for an accessor. A result that is itself live gets an effect
 * of its own, so that its changes do not call the accessor again.
 */
function run(slot: Slot, value: () => Renderable): void {
  const result = value();
  if (isLive(result)) {
    const live = isolate(result);
    createComputationNode(() => update(slot, live, getOwnerNode()), true);
  } else {
    update(slot, result, getOwnerNode());
  }
}

function hasAccessor(items: readonly Renderable[]): boolean {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (typeof item === 'function' || (isArray(item) && hasAccessor(item))) return true;
  }
  return false;
}

/** Bring the slot to `value`. `owner` is the render effect running this update, if any. */
function update(slot: Slot, value: Renderable, owner: OwnerNode | null): void {
  while (typeof value === 'function') value = value();
  let next: Node | Node[] | null;
  let text = false;
  if (value == null || typeof value === 'boolean') {
    next = null;
  } else if (typeof value === 'object') {
    if (isArray(value) || (value as Node).nodeType === 11) {
      const nodes: Node[] = [];
      normalize(isArray(value) ? value : [value], nodes, isArray(slot.current) ? slot.current : null);
      next = nodes.length === 0 ? null : nodes.length === 1 ? nodes[0]! : unique(nodes);
    } else {
      next = value as Node;
    }
  } else {
    // An effect disposed by its own accessor (an unmount during the update) must not write again.
    if (owner?.disposed) return;
    const data = typeof value === 'string' ? value : String(value);
    if (slot.text) {
      const node = slot.current as Text;
      if (node.data !== data) node.data = data;
      return;
    }
    next = document.createTextNode(data);
    text = true;
  }
  if (owner?.disposed) return;
  if (next === null && slot.marker === null && owner !== null) {
    // A live insert without a marker keeps an empty Text node while it renders nothing, so
    // content that comes back lands in the same place among its siblings.
    if (slot.text) {
      const node = slot.current as Text;
      if (node.data !== '') node.data = '';
      return;
    }
    next = document.createTextNode('');
    text = true;
  }
  // Moving or removing nodes runs handlers at once (blur, focus, custom elements): what they read
  // must not subscribe this insert.
  untrack(() => apply(slot, next));
  slot.text = text;
}

// Inserting a fragment empties it, but the same object is read again (a cached row or branch, an
// array beside an accessor): its nodes are kept here.
const fragments = new WeakMap<Node, Node[]>();

function fragmentNodes(fragment: Node): readonly Node[] {
  if (fragment.firstChild !== null) fragments.set(fragment, Array.from(fragment.childNodes));
  return fragments.get(fragment) ?? [];
}

/**
 * Flatten `items` into `nodes`, calling accessors and turning text into Text nodes. A string
 * at the same position as an unchanged Text node that an insert created in the previous render
 * reuses that node (a Text node the caller passed in is never taken for a string).
 */
function normalize(items: readonly Renderable[], nodes: Node[], prev: Node[] | null): void {
  for (let i = 0; i < items.length; i++) {
    let item = items[i];
    while (typeof item === 'function') item = item();
    if (item == null || typeof item === 'boolean') continue;
    if (typeof item === 'object') {
      if (isArray(item)) normalize(item, nodes, prev);
      else if ((item as Node).nodeType === 11) {
        for (const node of fragmentNodes(item as Node)) nodes.push(node);
      } else nodes.push(item as Node);
    } else {
      const data = typeof item === 'string' ? item : String(item);
      const old = prev === null ? undefined : prev[nodes.length];
      if (old !== undefined && (old as Text).data === data && created.has(old)) nodes.push(old);
      else {
        const node = document.createTextNode(data);
        created.add(node);
        nodes.push(node);
      }
    }
  }
}

// Text nodes that `normalize` created, so only those are reused for an equal string.
const created = new WeakSet<Node>();

// Reused by `unique`, which calls no user code, so it is never re-entered.
const seen = new Set<Node>();

/**
 * Drop repeated nodes. A node can be in the DOM only once; as when appending the same node twice,
 * its last position wins.
 */
function unique(nodes: Node[]): Node[] {
  const length = nodes.length;
  let start = length;
  for (let i = length - 1; i >= 0; i--) {
    const node = nodes[i]!;
    if (seen.has(node)) continue;
    seen.add(node);
    nodes[--start] = node;
  }
  seen.clear();
  if (start > 0) {
    nodes.copyWithin(0, start);
    nodes.length = length - start;
  }
  return nodes;
}

/** Remove `node` from `parent` if it is still there (another insert may have moved it). */
function detach(parent: Node, node: Node): void {
  if (node.parentNode === parent) parent.removeChild(node);
}

/** Replace the slot's current nodes with `next` in the DOM. */
function apply(slot: Slot, next: Node | Node[] | null): void {
  const current = slot.current;
  if (current === next) return;
  const parent = slot.parent;
  if (current === null) {
    // Nothing to replace: insert before the marker (or at the end).
    const before = slot.marker;
    if (isArray(next)) for (let i = 0; i < next.length; i++) parent.insertBefore(next[i]!, before);
    else parent.insertBefore(next!, before);
  } else if (next === null) {
    if (isArray(current)) for (let i = 0; i < current.length; i++) detach(parent, current[i]!);
    else detach(parent, current);
  } else if (!isArray(current) && !isArray(next)) {
    if (current.parentNode === parent) parent.replaceChild(next, current);
    else parent.insertBefore(next, slot.marker);
  } else {
    const a = isArray(current) ? current : [current];
    const last = a[a.length - 1]!;
    const after = slot.marker ?? (last.parentNode === parent ? last.nextSibling : null);
    // Moving a node takes the focus from it (or from inside it): give it back.
    const root = parent.getRootNode() as Document;
    const focused = root.activeElement as HTMLElement | null;
    reconcile(parent, a, isArray(next) ? next : [next], after);
    if (focused !== root.activeElement && parent.contains(focused)) focused!.focus({ preventScroll: true });
  }
  slot.current = next;
}

/**
 * Turn the DOM run `a` into `b` with few moves: skip the common prefix and suffix, handle pure
 * insertions, removals and a backward swap directly, and fall back to a map of `b`'s positions
 * (keeping runs that are already in order). This is the algorithm Solid calls reconcileArrays.
 * `a` is the previous render's array and is changed in place; `after` is the node after the run.
 */
function reconcile(parent: Node, a: Node[], b: Node[], after: Node | null): void {
  const bLength = b.length;
  let aEnd = a.length;
  let bEnd = bLength;
  let aStart = 0;
  let bStart = 0;
  let map: Map<Node, number> | null = null;

  while (aStart < aEnd || bStart < bEnd) {
    if (a[aStart] === b[bStart]) {
      // Common prefix.
      aStart++;
      bStart++;
      continue;
    }
    // Common suffix.
    while (a[aEnd - 1] === b[bEnd - 1]) {
      aEnd--;
      bEnd--;
    }
    if (aEnd === aStart) {
      // Only insertions left: before the first node of the suffix, or the end of the run.
      const node = bEnd < bLength ? (bStart ? b[bStart - 1]!.nextSibling : b[bEnd - bStart]!) : after;
      while (bStart < bEnd) parent.insertBefore(b[bStart++]!, node);
    } else if (bEnd === bStart) {
      // Only removals left (nodes that `b` still holds were moved already).
      while (aStart < aEnd) {
        const node = a[aStart++]!;
        if (map === null || !map.has(node)) detach(parent, node);
      }
    } else if (a[aStart] === b[bEnd - 1] && b[bStart] === a[aEnd - 1]) {
      // Backward swap of the first and last nodes.
      const node = a[--aEnd]!.nextSibling;
      parent.insertBefore(b[bStart++]!, a[aStart++]!.nextSibling);
      parent.insertBefore(b[--bEnd]!, node);
      a[aEnd] = b[bEnd]!;
    } else {
      if (map === null) {
        map = new Map();
        for (let i = bStart; i < bEnd; i++) map.set(b[i]!, i);
      }
      const index = map.get(a[aStart]!);
      if (index === undefined) {
        detach(parent, a[aStart++]!);
      } else if (bStart < index && index < bEnd) {
        // How many nodes from a[aStart] on already sit in b's order?
        let i = aStart;
        let sequence = 1;
        while (++i < aEnd && i < bEnd) {
          if (map.get(a[i]!) !== index + sequence) break;
          sequence++;
        }
        if (sequence > index - bStart) {
          // A long run is in place: insert the nodes before it.
          const node = a[aStart]!;
          while (bStart < index) parent.insertBefore(b[bStart++]!, node);
        } else {
          parent.replaceChild(b[bStart++]!, a[aStart++]!);
        }
      } else {
        aStart++;
      }
    }
  }
}
