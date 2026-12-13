import { splitProps } from '../reactive/props.js';
import { memo, untrack } from '../reactive/signal.js';
import { spread } from '../web/spread.js';
import type { Component, Renderable } from '../web/types.js';

// The tags created as SVG: a short list for size, of those likely to be chosen at run time. Other
// names, including those HTML also has (`a`, `title`, `style`), are created as HTML.
const SVG = /^(svg|g|path|circle|ellipse|line|rect|polyline|polygon|text|tspan|defs|use)$/;

/**
 * Render the tag name or component in `props.component` with the other props (getters stay live);
 * `null` or `undefined` renders nothing. A change of `component` disposes the previous render.
 */
export function Dynamic<P extends object>(
  props: { component: Component<P> | string | null | undefined } & P,
): Renderable {
  const component = memo(() => props.component);
  const rest = splitProps(props, ['component'])[1] as unknown as P;
  return memo(() => {
    const tag = component();
    // Untracked: only a change of `component` renders again.
    return untrack(() => {
      if (typeof tag === 'function') return tag(rest);
      if (!tag) return null;
      const el = SVG.test(tag)
        ? document.createElementNS('http://www.w3.org/2000/svg', tag)
        : document.createElement(tag);
      spread(el, rest as Record<string, unknown>);
      return el;
    });
  });
}
