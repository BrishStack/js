/**
 * Event listeners, delegated and native, and directives (`ref`, `use:name`): what compiled code and
 * `html` templates call. A handler is stored or attached as it is, never read as a live value.
 */
import { onCleanup } from '@brishstack/signals';
import { untrack } from '@brishstack/signals';
import type { Accessor } from '@brishstack/signals';

/** A listener function, or an object with `handleEvent` that also holds the listener options. */
export type EventHandler =
  | ((e: Event) => void)
  | { handleEvent(e: Event): void; passive?: boolean; capture?: boolean; once?: boolean };

/** The bubbling events that are delegated; every other event gets a listener on its element. */
export const DELEGATED =
  /^(beforeinput|click|contextmenu|dblclick|focusin|focusout|input|keydown|keyup|mouse(down|move|out|over|up)|pointer(down|move|out|over|up)|touch(end|move|start))$/;

/**
 * On a portal's wrapper: the node left where the Portal was placed. A symbol, so markup cannot fake
 * it (a form control or an `id` can shadow a string-named property).
 */
export const HOST: unique symbol = Symbol();

/** One symbol for each event type: where an element keeps its delegated handler, out of markup's reach. */
const keys = new Map<string, symbol>();

type PathNode = Node & { [key: symbol]: unknown; [HOST]?: Node; disabled?: unknown };

// Through the getters of `Node`: an element named `parentNode` or `nodeType` shadows the property
// of its `<form>`, or of `document`.
function read(node: Node, name: 'parentNode' | 'nodeType'): unknown {
  return Reflect.get(Node.prototype, name, node);
}

// The window ends a path and is no `Node`. Only a window is its own `window`, whatever the markup.
function isShadowRoot(node: Node): node is ShadowRoot {
  return (node as unknown as Window).window !== (node as unknown) && read(node, 'nodeType') === 11;
}

/**
 * Add `handler` to `target`, with the options of a handler object; returns the remover. Through
 * `EventTarget`: an element named `addEventListener` shadows the method of its `<form>`, or of
 * `document`.
 */
export function attach(target: EventTarget, name: string, handler: EventHandler): () => void {
  const options = typeof handler === 'object' ? handler : undefined;
  EventTarget.prototype.addEventListener.call(target, name, handler, options);
  return () => EventTarget.prototype.removeEventListener.call(target, name, handler, options);
}

/**
 * Listen once on `doc` for each event type in `names`, for the handlers that `addEventListener`
 * delegates. Calling it again adds nothing: a document holds one listener per type.
 */
export function delegateEvents(names: readonly string[], doc: Document | undefined = globalThis.document): void {
  // Compiled modules call this when they load, which may be on a server.
  if (!doc) return;
  // The DOM ignores a listener that is already there.
  for (const name of names) attach(doc, name, dispatch);
}

/**
 * Call the delegated handlers from the event's target up to the document, as bubbling would; from a
 * portal's wrapper the way goes on where the Portal was placed (`HOST`), as in the component tree.
 * The path is read before any handler runs, so a handler may remove its own element.
 */
function dispatch(e: Event): void {
  const key = keys.get(e.type);
  // No element has a delegated handler for this type.
  if (!key) return;
  const path = e.composedPath() as PathNode[];
  for (let i = 0; i < path.length; i++) {
    const host = path[i]![HOST];
    if (!host) continue;
    path.length = i + 1;
    // Content that holds its own marker leads back into the path: stop there.
    let node = read(host, 'parentNode') as PathNode | null;
    while (node && !path.includes(node)) {
      path.push(node);
      node = (read(node, 'parentNode') || (isShadowRoot(node) ? node.host : null)) as PathNode | null;
    }
  }
  // Outside a shadow root that holds the target, the browser shows the root's host as the target; a
  // slotted target only passes through the root and stays. Decided before any handler can move it.
  let target = path[0] as Node;
  const targets = path.map((node) => {
    const shown = target;
    if (isShadowRoot(node) && node.contains(target)) target = node.host;
    return shown;
  });
  try {
    for (let i = 0; i < path.length; i++) {
      const node = path[i]!;
      const handler = node[key] as EventHandler | undefined;
      const plain = typeof handler === 'function';
      const run: unknown = plain ? handler : handler?.handleEvent;
      if (typeof run === 'function' && node.disabled !== true) {
        Object.defineProperty(e, 'target', { configurable: true, value: targets[i] });
        Object.defineProperty(e, 'currentTarget', { configurable: true, value: node });
        run.call(plain ? node : handler, e);
        if (e.cancelBubble) break;
      }
    }
  } finally {
    // Give the event its own getters back.
    delete (e as { target?: unknown }).target;
    delete (e as { currentTarget?: unknown }).currentTarget;
  }
}

/**
 * Call `handler` for `name` events on `el`. With `delegate` (for `onClick` and the like) it is kept
 * on the element, replacing the one before, and runs from the document listener that
 * `delegateEvents` added; it lives as long as the element, and listener options do not apply.
 * Otherwise (`on:name`, and events that do not bubble) it is a listener on the element with the
 * exact name and the options of a handler object, removed when the current owner is disposed.
 */
export function addEventListener(el: Element, name: string, handler: EventHandler, delegate?: boolean): void {
  if (delegate) {
    let key = keys.get(name);
    if (!key) keys.set(name, (key = Symbol()));
    (el as unknown as Record<symbol, unknown>)[key] = handler;
    return;
  }
  // An optional handler prop that was not given.
  if (handler) onCleanup(attach(el, name, handler));
}

/**
 * Run a `ref` or `use:name` directive on `el`, once and untracked, in the current owner. `arg` is
 * passed as it is, so the directive can read it live; a function the directive returns runs on cleanup.
 */
export function use<A>(directive: (el: Element, arg: Accessor<A>) => void, el: Element, arg?: Accessor<A>): void {
  untrack(() => {
    const cleanup: unknown = directive(el, arg!);
    if (typeof cleanup === 'function') onCleanup(cleanup as () => void);
  });
}
