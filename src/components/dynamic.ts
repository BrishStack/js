import { splitProps } from '../reactive/props.js';
import { memo, untrack } from '../reactive/signal.js';
import { createComponent } from '../web/component.js';
import { spread } from '../web/spread.js';
import type { Component, JSX, Renderable } from '../web/types.js';

type Tag = keyof JSX.IntrinsicElements;

type ElementOf<K> = K extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[K]
  : K extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[K]
    : K extends keyof MathMLElementTagNameMap
      ? MathMLElementTagNameMap[K]
      : Element;

type KeysOfAny<T> = T extends unknown ? keyof T : never;
type ValueInAny<T, P> = T extends unknown ? (P extends keyof T ? T[P] : never) : never;
type IsUnion<T, All = T> = T extends unknown ? ([All] extends [T] ? false : true) : never;

/**
 * The attributes of one of several tags: a handler or `ref` gets the union of their elements (a union
 * of attribute types would leave its parameter untyped), and each tag's own attributes are accepted.
 */
type UnionAttributes<K extends Tag> = JSX.BaseAttributes<ElementOf<K>> & {
  [P in Exclude<KeysOfAny<JSX.IntrinsicElements[K]>, keyof JSX.BaseAttributes<Element>>]?: ValueInAny<
    JSX.IntrinsicElements[K],
    P
  >;
};

type TagAttributes<K extends Tag> = true extends IsUnion<K> ? UnionAttributes<K> : JSX.IntrinsicElements[K];

/**
 * Render the tag name or component in `props.component` with the other props (getters stay live);
 * `null` or `undefined` renders nothing. A change of `component` disposes the previous render.
 * A tag name HTML does not know is created as SVG (custom elements, with their hyphen, are HTML);
 * the names both have (`a`, `title`, `style`, `script`) are created as HTML.
 */
export function Dynamic<K extends Tag>(
  // Its props are set by `spread`, which makes `innerHTML` an attribute: only `prop:innerHTML` parses.
  props: { component: K | null | undefined; innerHTML?: never } & TagAttributes<K>,
): Renderable;
export function Dynamic<P extends object>(props: { component: Component<P> | null | undefined } & P): Renderable;
// A tag name or a component known only at run time. A name the elements above have is left to the
// first signature, so that a wrong prop on it stays an error.
export function Dynamic<S extends string, P extends object>(
  props: { component: (S extends Tag ? never : S) | Component<P> | null | undefined } & P,
): Renderable;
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
