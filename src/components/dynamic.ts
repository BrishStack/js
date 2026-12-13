import { splitProps } from '../reactive/props.js';
import { memo, untrack } from '../reactive/signal.js';
import { createComponent } from '../web/component.js';
import { spread } from '../web/spread.js';
import type { Component, Renderable } from '../web/types.js';

/**
 * Render the tag name or component in `props.component` with the other props (getters stay live);
 * `null` or `undefined` renders nothing. A change of `component` disposes the previous render.
 * A tag name HTML does not know is created as SVG (custom elements, with their hyphen, are HTML);
 * the names both have (`a`, `title`, `style`, `script`) are created as HTML.
 */
export function Dynamic<P extends object>(
  props: { component: Component<P> | string | null | undefined } & P,
): Renderable {
  const component = memo(() => props.component);
  const rest = splitProps(props, ['component'])[1] as unknown as P;
  return memo(() => {
    const tag = component();
    // Untracked: only a change of `component` renders again.
    if (typeof tag === 'function') return createComponent(tag, rest);
    return untrack(() => {
      if (!tag) return null;
      let el: Element = document.createElement(tag);
      // Firefox does not count `image` as unknown.
      if (el instanceof HTMLUnknownElement || tag === 'image')
        el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      spread(el, rest as Record<string, unknown>);
      return el;
    });
  });
}
