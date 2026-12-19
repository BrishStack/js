/**
 * `html`, `svg` and `mathml`: tagged templates for pages with no build step. Each literal is parsed
 * once (see parse.ts) and cloned per call. Values go through the same helpers as compiled code, so
 * the same rules hold: text is text, URLs are sanitised, `on…` never becomes an attribute.
 */
import { renderEffect, untrack } from '@brishstack/signals';
import { classList, className, setAttribute, style } from '../dom/attributes.js';
import { addEventListener, DELEGATED, delegateEvents, type EventHandler, use } from '../dom/events.js';
import { insert } from '../dom/insert.js';
import { spread } from '../dom/spread.js';
import type { Renderable } from '@brishstack/js';
import { ssr } from '../ssr.js';
import { compile } from './parse.js';

type Tag = (strings: TemplateStringsArray, ...values: unknown[]) => Renderable;
// The helpers each take their own value type; a template passes whatever its slot holds.
type Write = (el: Element, value: never, prev: never) => void;

// What a binding does, decided once per literal.
const NODE = 0;
const DELEGATE = 1;
const LISTEN = 2;
const REF = 3;
const USE = 4;
const SPREAD = 5;
const WRITE = 6;
const COPY = 7;
// A node slot alone in its element: no marker, the value is inserted into the element.
const ALONE = 8;

/** [path, kind, the event type or the writer, parts]: see `Binding` in parse.ts. */
type Prepared = [path: number[], kind: number, arg: string | Write | null, parts: (string | number)[]];

interface Template {
  content: DocumentFragment;
  bindings: Prepared[];
  top: number[] | null;
}

const cache = new WeakMap<TemplateStringsArray, Template>();

function prepare(strings: TemplateStringsArray, namespace: 'svg' | 'mathml' | undefined): Template {
  // Only a template literal's own strings are parsed as markup: a forged or parsed array (from
  // JSON, or user text) must not reach the parser through the `bs` policy.
  if (!Array.isArray(strings) || !Object.hasOwn(strings, 'raw') || !Object.isFrozen(strings)) {
    throw new TypeError('@brishstack/js: html must be called as a tagged template');
  }
  // A tagged template gets `undefined` for text with an escape it cannot read.
  if ((strings as readonly unknown[]).includes(undefined)) {
    throw new SyntaxError('@brishstack/js: html: invalid escape sequence in the template (such as \\u or \\01)');
  }
  const { content, bindings, top } = compile(strings, namespace);
  const prepared = bindings.map(([path, name, parts]): Prepared => {
    let kind = WRITE;
    let arg: string | Write | null = null;
    // Names match in any case, as HTML attribute names do; the part after a prefix keeps its case.
    const lower = name?.toLowerCase();
    const prefix = lower?.slice(0, 5);
    if (name === null) {
      kind = NODE;
      let marker: Node = content;
      for (const k of path) {
        marker = marker.firstChild!;
        for (let n = k; n > 0; n--) marker = marker.nextSibling!;
      }
      if (marker.parentNode !== content && !marker.previousSibling && !marker.nextSibling) {
        // Alone in its element: drop the marker and bind the element instead.
        (marker as ChildNode).remove();
        path = path.slice(0, -1);
        kind = ALONE;
      }
    } else if (lower!.startsWith('on')) {
      // `on:name` is native with the exact name; `onName` is lowercased and delegated if it can be.
      const exact = name[2] === ':';
      arg = exact ? name.slice(3) : lower!.slice(2);
      kind = !exact && DELEGATED.test(arg) ? DELEGATE : LISTEN;
      if (kind === DELEGATE) delegateEvents([arg]);
    } else if (lower === 'ref') kind = REF;
    else if (lower!.startsWith('use:')) kind = USE;
    else if (name === '...') kind = SPREAD;
    else if (lower === 'class' || lower === 'classname') arg = className;
    else if (lower === 'style' || lower === 'classlist') {
      // Their writers compare with the last object: a copy, so one changed in place still differs.
      kind = COPY;
      arg = lower === 'style' ? style : classList;
    } else {
      const attribute =
        prefix === 'attr:'
          ? name.slice(5)
          : prefix === 'prop:'
            ? `prop:${name.slice(5)}`
            : lower === 'value'
              ? lower
              : name;
      arg = (el: Element, value: unknown) => setAttribute(el, attribute, value);
    }
    return [path, kind, arg, parts];
  });
  return { content, bindings: prepared, top };
}

/** A slot's value; an accessor is called (and tracked, inside an effect), however deeply nested. */
function read(value: unknown): unknown {
  while (typeof value === 'function') value = value();
  return value;
}

function tag(namespace?: 'svg' | 'mathml'): Tag {
  return (strings, ...values) => {
    if (ssr.html) return ssr.html(strings, values) as Renderable;
    let template = cache.get(strings);
    if (!template) cache.set(strings, (template = prepare(strings, namespace)));
    const { content, bindings, top } = template;
    const templateRoot = top ? content : content.firstChild!;
    const root = (!top && ssr.claim?.(templateRoot)) || document.importNode(templateRoot, true);
    // Find every target before any binding changes the tree.
    const targets: Node[] = [];
    for (let k = 0; k < bindings.length; k++) {
      const path = bindings[k]![0];
      let node: Node = root;
      for (let step = top ? 0 : 1; step < path.length; step++) {
        node = node.firstChild!;
        for (let n = path[step]!; n > 0; n--) node = node.nextSibling!;
      }
      targets.push(node);
    }
    for (let k = 0; k < bindings.length; k++) {
      const [, kind, arg, parts] = bindings[k]!;
      const node = targets[k]!;
      const el = node as Element;
      const whole = parts.length === 3 && parts[0] === '' && parts[2] === '';
      const value = whole ? values[parts[1] as number] : undefined;
      if (kind === ALONE) {
        insert(node, value as Renderable);
      } else if (kind === NODE) {
        insert(node.parentNode!, value as Renderable, node);
        // A value that cannot change needs no marker.
        if (typeof value !== 'function' && !Array.isArray(value)) (node as ChildNode).remove();
      } else if (kind === DELEGATE || kind === LISTEN) {
        const handler = value as EventHandler | undefined;
        if (
          typeof handler === 'function' ||
          typeof (handler as { handleEvent?: unknown })?.handleEvent === 'function'
        ) {
          addEventListener(el, arg as string, handler!, kind === DELEGATE);
        }
      } else if (kind === REF) {
        if (typeof value === 'function') use(value as (el: Element) => void, el);
        else if (value) (value as { current?: Element }).current = el;
      } else if (kind === USE) {
        // `use:name=${directive}` or `use:name=${[directive, arg]}`; an arg that is not a function is wrapped.
        const [directive, input] = Array.isArray(value) ? value : [value];
        if (typeof directive === 'function') use(directive, el, typeof input === 'function' ? input : () => input);
      } else if (kind === SPREAD) {
        if (value) spread(el, value as Record<string, unknown>, { skipChildren: true });
      } else {
        const write = arg as Write;
        const get = whole
          ? () => read(value)
          : () => parts.map((part, n) => (n & 1 ? (read(values[part as number]) ?? '') : part)).join('');
        if (
          whole
            ? typeof value !== 'function'
            : !parts.some((part, n) => n & 1 && typeof values[part as number] === 'function')
        ) {
          write(el, get() as never, undefined as never);
        } else {
          let prev: unknown;
          let written = false;
          renderEffect(() => {
            let next = get();
            // The DOM already holds it (a copy of an object never does).
            if (written && next === prev) return;
            written = true;
            if (kind === COPY && next && typeof next === 'object') next = { ...next };
            // Writing can run element code (custom elements): what it reads must not subscribe this effect.
            untrack(() => write(el, next as never, prev as never));
            prev = next;
          });
        }
      }
    }
    if (!top) return root;
    const out: unknown[] = [];
    let k = 0;
    for (let node = root.firstChild; node; node = node.nextSibling) {
      const slot = top[k++]!;
      out.push(slot < 0 ? node : values[slot]);
    }
    return (out.length === 1 ? out[0] : out) as Renderable;
  };
}

/**
 * Build DOM from a template literal. A `${…}` can be a node's content (text, a node, an array, or a
 * function, which stays live), a whole or partial attribute value (live when any part is a
 * function), or the text of a `<textarea>` or `<title>`. Attribute names follow JSX: `onClick` (in
 * any case, delegated where the event bubbles), `on:name` (native, exact name; a handler object
 * gives listener options), `ref`, `use:name` (a directive, or `[directive, arg]`), `prop:name`,
 * `attr:name`, `class`, `classList`, `style` and `...` (a spread of an object of props; getters stay
 * live). A function in any other attribute is an accessor: to set a function as a property, return
 * it from one (`prop:fn=${() => fn}`). One root element is returned as itself; several roots, or a
 * `${…}` at the top level, come back as an array (whose live parts stay live wherever it is
 * inserted). A `${…}` in a tag name, an attribute name, a comment or a `<script>`/`<style>` throws.
 */
export const html: Tag = tag();
/** `html` for SVG content without an `<svg>` root: `` svg`<circle r=${r} />` ``. */
export const svg: Tag = tag('svg');
/** `html` for MathML content without a `<math>` root. */
export const mathml: Tag = tag('mathml');
