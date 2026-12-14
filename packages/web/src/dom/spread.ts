import { onCleanup } from '@brishstack/signals';
import { renderEffect, untrack } from '@brishstack/signals';
import { classList, className, setAttribute, style } from './attributes.js';
import { addEventListener, attach, DELEGATED, delegateEvents, type EventHandler, use } from './events.js';
import { insert } from './insert.js';
import type { Renderable } from '@brishstack/js';

type Props = Record<string, unknown>;

// The properties that parse markup. A spread object may come from data, so it never writes them.
const SINK = /^((attr|prop):)*prop:((inner|outer)html|srcdoc)$/i;

// Keys the effect never reads: the unsafe ones, also behind a prefix; `attr:prop:`, which would write
// a property; and the two handled once.
const SKIP = /^(attr:prop:|((attr:|prop:)*(__proto__|constructor|prototype)|children|ref)$)/;

/**
 * Apply a props object to `el`: `class`/`className`, `classList`, `style`, `on…` (delegated where
 * the event allows it) and `on:name` (native), `prop:name`, `attr:name`, `ref` (a callback, or an
 * object whose `current` is set), `children` (unless `skipChildren`), anything else an attribute.
 * Writes go through the attribute helpers, so their security rules hold, and no key here parses
 * markup: `prop:innerHTML`, `prop:outerHTML` and `prop:srcdoc` are ignored (write them outside the
 * spread, or call `setProp`). Getters stay live; event handlers and `ref` are read untracked, and so
 * is what a write runs (custom elements). A key that disappears is cleared. `svg` is accepted for
 * compiled code: the helpers treat both namespaces alike.
 */
export function spread(el: Element, props: Props, options?: { svg?: boolean; skipChildren?: boolean }): void {
  // No prototype: a key such as `valueOf` must read as absent once it is gone.
  let prev: Props = Object.create(null);
  // Removers of the native listeners, by key.
  const off: Record<string, () => void> = {};
  // Children first: a `<select value>` needs its options.
  if (!options?.skipChildren && 'children' in props) insert(el, () => props.children as Renderable);
  onCleanup(() => {
    for (const key in off) off[key]!();
  });
  renderEffect(() => {
    const next: Props = Object.create(null);
    for (const key of Object.keys(props)) {
      if (SKIP.test(key) || SINK.test(key)) continue;
      let value = key.startsWith('on') ? untrack(() => props[key]) : props[key];
      // Copied, so that a store or an object changed in place is read here and can be compared.
      if ((key === 'style' || key === 'classList') && value && typeof value === 'object') value = { ...value };
      next[key] = value;
    }
    // Writing can run element code (custom elements): what it reads must not subscribe this effect.
    untrack(() => {
      for (const key in { ...prev, ...next }) {
        const value = next[key];
        const old = prev[key];
        if (value === old || key === 'classList') continue;
        if (key === 'class' || key === 'className') className(el, value);
        else if (key === 'style') {
          // A removed object clears its own keys only.
          style(el, (value ?? (typeof old === 'object' ? {} : null)) as string | Props | null, old);
        } else if (key.startsWith('on')) {
          off[key]?.();
          listen(el, key, value as EventHandler | undefined, off);
        } else setAttribute(el, key.startsWith('attr:') ? key.slice(5) : key, value ?? null);
      }
      // After `class`, which replaces the whole attribute.
      classList(el, next.classList as Props, prev.classList as Props);
    });
    prev = next;
  });
  const ref = untrack(() => props.ref) as ((el: Element) => void) | { current?: Element } | undefined;
  if (typeof ref === 'function') use(ref, el);
  else if (ref) ref.current = el;
}

/** Set or clear the listener of an `on…` key. Anything that cannot listen clears it. */
function listen(el: Element, key: string, value: EventHandler | undefined, off: Record<string, () => void>): void {
  const exact = key[2] === ':';
  let name = key.slice(exact ? 3 : 2);
  if (!exact) name = name.toLowerCase();
  const handler =
    typeof value === 'function' || (value as { handleEvent?: unknown } | undefined)?.handleEvent ? value : undefined;
  if (!exact && DELEGATED.test(name)) {
    delegateEvents([name]);
    addEventListener(el, name, handler!, true);
  } else if (handler) off[key] = attach(el, name, handler);
}
