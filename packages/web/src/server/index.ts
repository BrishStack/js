/**
 * Rendering to an HTML string, on a server or anywhere without a DOM. The same components and
 * `html` templates run as in the browser; while a render runs, the `html` tag, `Dynamic` and `Portal`
 * build markup instead of nodes, and effects and `onMount` do not run.
 */
import { createRoot, memo, onCleanup, untrack } from '@brishstack/signals';
import { setServerRendering } from '@brishstack/signals/internal';
import { type Renderable, splitProps } from '@brishstack/js';
import { serverRender } from '@brishstack/js/internal';
import { safeUrl, sanitizeUrl } from '../dom/attributes.js';
import { markup } from '../html/parse.js';
import { ssr as hooks } from '../ssr.js';

/**
 * Markup, kept apart from text, which is escaped. It is written when the page is, from values that
 * the template's slots computed when it was made (see `computeSlot`).
 */
class Markup implements Place {
  /** The number `hydrate` finds this template's element by, as the last `number()` gave it. */
  key: number | undefined;
  memo: Place | undefined;
  depth = 0;
  time = 0;
  constructor(readonly write: () => string) {}
}

/** Where something was made: when, and in which memo. */
interface Place {
  memo: Place | undefined;
  depth: number;
  time: number;
}
/** Put `made` where `current` is now, or in `memo`. */
function put(made: Place, current: State, memo = current.memo): Place {
  made.memo = memo;
  made.depth = (memo?.depth ?? 0) + 1;
  made.time = current.clock++;
  return made;
}

const isIn = (memo: Place | undefined, outer: Place): boolean =>
  memo === outer || (memo !== undefined && isIn(memo.memo, outer));

/**
 * What a memo computes, with its place kept from the first run on: the browser needs one run, so what a
 * later one makes belongs where the first was. So does a memo that a later run makes and returns, such as
 * a branch that shows at last, although it runs when its reader gets to it.
 */
function placed<T>(compute: () => T): () => T {
  const current = state;
  const maker = current.late ? current.memo : undefined;
  let own: Place | undefined;
  return () => {
    const { memo, late } = current;
    current.late ||= own !== undefined || maker !== undefined;
    own ??= put({ memo, depth: 0, time: 0 }, current, maker && !isIn(memo, maker) ? maker : memo);
    current.memo = own;
    try {
      return compute();
    } finally {
      current.memo = memo;
      current.late = late;
    }
  };
}

/** A template, which the browser makes too, until what made it runs again or ends. */
function template(write: () => string): Markup {
  const markup = new Markup(write);
  // Outside a render nothing ends it.
  if (!hooks.html) return markup;
  const current = state;
  put(markup, current);
  current.made.add(markup);
  current.stale = true;
  onCleanup(() => {
    current.made.delete(markup);
    current.stale = true;
  });
  return markup;
}

/** Number the templates in the order the browser makes them, however many passes the server took. */
function number(current: State): void {
  if (!current.stale) return;
  current.stale = false;
  const inOrder = [...current.made].sort((one, other) => {
    let a: Place = one;
    let b: Place = other;
    while (a.depth > b.depth) a = a.memo!;
    while (b.depth > a.depth) b = b.memo!;
    while (a.memo !== b.memo) [a, b] = [a.memo!, b.memo!];
    return a.time - b.time;
  });
  inOrder.forEach((markup, i) => {
    markup.key = i;
  });
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Text for an element's content or, with `quoted`, for a quoted attribute value. */
export const escapeHtml = (text: string, quoted = false): string =>
  text.replace(quoted ? /[&<>"]/g : /[&<>]/g, (c) => ENTITIES[c]!);

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const URL_NAMES = /^((xlink:)?href|src|(form)?action|data)$/;
const ANIMATION_NAMES = /^(to|from|values)$/;
// What never becomes markup: listeners, directives, properties, and what parses its value as a page.
const LEFT_OUT = /^(on|use:|prop:|ref$|children$|srcdoc$|\.\.\.$)/i;

/** Accessors are read once: a server render is a snapshot. */
function read(value: unknown): unknown {
  while (typeof value === 'function') value = (value as () => unknown)();
  return value;
}

/** What a value renders as between tags. */
function content(value: unknown): string {
  value = read(value);
  if (value == null || typeof value === 'boolean') return '';
  if (value instanceof Markup) return value.write();
  if (Array.isArray(value)) return value.map(content).join('');
  // A node, or any other object, has no markup of its own.
  if (typeof value === 'object') return '';
  return escapeHtml(String(value));
}

const cssName = (name: string) => (name.includes('-') ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

/** One attribute as markup: ` name="value"`, ` name`, or nothing. */
function attribute(name: string, value: unknown): string {
  const lower = name.toLowerCase();
  if (lower.startsWith('attr:')) return attribute(name.slice(5), value);
  if (LEFT_OUT.test(lower)) return '';
  value = read(value);
  if (lower === 'classlist') {
    const on = Object.keys((value as object | null) ?? {}).filter((key) =>
      read((value as Record<string, unknown>)[key]),
    );
    return on.length > 0 ? ` class="${escapeHtml(on.join(' '), true)}"` : '';
  }
  if (lower === 'style' && value !== null && typeof value === 'object') {
    const rules = Object.entries(value)
      .map(([key, rule]) => [key, read(rule)] as const)
      .filter(([, rule]) => rule != null && rule !== false && rule !== '')
      .map(([key, rule]) => `${cssName(key)}:${rule}`);
    return rules.length > 0 ? ` style="${escapeHtml(rules.join(';'), true)}"` : '';
  }
  if (value == null || value === false) return '';
  const written = lower === 'classname' ? 'class' : name;
  if (value === true) return ` ${written}`;
  let text = String(value);
  if (URL_NAMES.test(lower)) text = safeUrl(lower, text);
  else if (ANIMATION_NAMES.test(lower) && text.split(';').some((part) => sanitizeUrl(part) !== part)) text = '#';
  return ` ${written}="${escapeHtml(text, true)}"`;
}

/** A props object as attributes, as `spread` would write them. */
function attributes(props: Record<string, unknown>): string {
  let out = '';
  for (const key of Object.keys(props)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    // A field starts from the attribute of the same name.
    const name = key === 'prop:value' || key === 'prop:checked' ? key.slice(5) : key;
    // What is left out is not even read: reading the children makes them again.
    if (!LEFT_OUT.test(name)) out += attribute(name, props[key]);
  }
  return out;
}

interface Prepared {
  text: string;
  names: string[];
  /** A node slot, an attribute renamed to its marker (with the value written after it), or a slot in the text of a textarea or title. */
  pattern: RegExp;
  /** A slot inside an attribute value. */
  slot: RegExp;
}

const prepared = new WeakMap<TemplateStringsArray, Prepared>();

/** Whitespace inside start tags is not part of the page: one space between attributes, none before `>`. */
function tidy(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c !== '<' || !/[a-z]/i.test(text[i + 1] ?? '')) {
      out += c;
      continue;
    }
    let quote = '';
    let space = false;
    for (; i < text.length; i++) {
      const d = text[i]!;
      if (quote) {
        if (d === quote) quote = '';
      } else if (/\s/.test(d)) {
        space = true;
        continue;
      } else if (d === '"' || d === "'") quote = d;
      if (space && d !== '>') out += ' ';
      space = false;
      out += d;
      if (!quote && d === '>') break;
    }
  }
  return out;
}

function prepare(strings: TemplateStringsArray): Prepared {
  const names: string[] = [];
  // Lowercase letters and digits: the same alphabet the browser's markers use.
  const key = `bs${Math.random().toString(36).slice(2, 10)}`;
  return {
    text: tidy(markup(strings, names, key)),
    names,
    pattern: new RegExp(
      `<!--\\$${key}(\\d+)\\$-->| ?\\$${key}(\\d+)(?![\\d$])(?:=("[^"]*"|'[^']*'|[^\\s>]*))?|\\$${key}(\\d+)\\$`,
      'g',
    ),
    slot: new RegExp(`\\$${key}(\\d+)\\$`, 'g'),
  };
}

/**
 * A live slot, as the browser's `insert` treats one: a computation of its own, run now. What it reads
 * is read inside the boundaries around the template (a `Suspense` waits for it, an `ErrorBoundary`
 * catches what it throws), while the computation that made the template does not depend on it, so a
 * change does not make the template, or the components in it, again.
 */
function computeSlot(value: unknown): unknown {
  // The items of a list, each where it stands, as the browser reads them.
  if (Array.isArray(value)) return value.map(computeSlot);
  if (typeof value !== 'function') return value;
  const computed = memo(() => computeSlot(read(value)));
  untrack(computed);
  return computed;
}

/** The server's `html`: the same literal, with each slot written as markup. */
function html(strings: TemplateStringsArray, given: unknown[]): Markup {
  let found = prepared.get(strings);
  if (!found) prepared.set(strings, (found = prepare(strings)));
  const { text, names, pattern, slot } = found;
  const { hydrateHtml } = state;
  let values: unknown[] = [];
  const result = template(() => {
    const rendered = text.replace(pattern, (_, node?: string, named?: string, raw?: string, rcdata?: string) => {
      if (node !== undefined) return content(values[Number(node)]);
      if (rcdata !== undefined) return escapeHtml(String(read(values[Number(rcdata)]) ?? ''));
      const name = names[Number(named)]!;
      if (raw === undefined) return name === '...' ? '' : attribute(name, true);
      const unquoted = raw[0] === '"' || raw[0] === "'" ? raw.slice(1, -1) : raw;
      const parts = unquoted.split(slot);
      // The whole value is one slot: its value as it is, which may be an object.
      if (parts.length === 3 && parts[0] === '' && parts[2] === '') {
        const value = values[Number(parts[1])];
        return name === '...' ? attributes(read(value) as Record<string, unknown>) : attribute(name, value);
      }
      // Static text and slots: odd parts are slot numbers.
      return attribute(
        name,
        parts.map((part, i) => (i % 2 ? String(read(values[Number(part)]) ?? '') : part)).join(''),
      );
    });
    if (!hydrateHtml) return rendered;
    // Stamp hydration key on the root element when hydrating `html` templates.
    const trimmed = rendered.trimStart();
    if (!trimmed.startsWith('<') || trimmed.startsWith('<!') || trimmed.startsWith('</')) return rendered;
    const tagEnd = trimmed.search(/[\s/>]/);
    if (tagEnd === -1) return rendered;
    const lead = rendered.length - trimmed.length;
    const key = ` data-hk="${result.key}"`;
    // If the entire inner content is dynamic (single node slot), mark it `data-ht` so hydrate clears it before matching.
    const openEnd = trimmed.indexOf('>');
    const alone =
      openEnd > 0 &&
      trimmed[openEnd - 1] !== '/' &&
      text.includes('<!--$') &&
      trimmed.indexOf('<', openEnd + 1) === trimmed.lastIndexOf('</');
    return `${rendered.slice(0, lead + tagEnd)}${key}${alone ? ' data-ht' : ''}${trimmed.slice(tagEnd)}`;
  });
  values = given.map(computeSlot);
  return result;
}

/** The server's `Dynamic` with a tag name. */
function element(tag: string, props: Record<string, unknown>): Markup {
  // As in the browser: never a script, whatever the name says.
  if (/^(\w+:)?script$/i.test(tag)) return new Markup(() => '');
  // A template like any other, made before its children, so that `hydrate` finds the element again.
  let children: unknown;
  const isText = /^textarea$/i.test(tag);
  const { hydrateHtml } = state;
  const result = template(() => {
    const key = hydrateHtml === false ? '' : ` data-hk="${result.key}"`;
    const own = isText ? splitProps(props, ['value', 'prop:value'])[1] : props;
    const open = `<${tag}${key}${attributes(own)}`;
    if (VOID.test(tag)) return `${open}>`;
    const inside = isText
      ? escapeHtml(String(read(props['prop:value'] ?? props.value ?? children) ?? ''))
      : content(children);
    // What the browser fills in is marked, and `hydrate` takes it out first.
    return `${open}${key && inside ? ' data-ht' : ''}>${inside}</${tag}>`;
  });
  // Computed now, as the browser inserts them: inside the boundaries around the element.
  children = computeSlot(() => props.children);
  return result;
}

// ---- What JSX compiled for the server calls ----------------------------------------------------
// The compiler writes the markup it can see as strings and leaves holes for the rest: a child, an
// attribute, or an element with a spread. The components around them compile as for the browser.

export { createComponent, mergeProps } from '@brishstack/js';
export { memo, untrack } from '@brishstack/signals';

/** Refs and directives: compiled JSX passes a component's `ref` on with this, and on the server nothing runs it. */
export function use(): void {}

/**
 * Markup with holes: `ssr(strings)(...holes)`. The template's key is written after the root's tag
 * name (between the first two strings). The template is made before its holes, as in the browser.
 */
export function ssr(strings: readonly string[]): (...holes: unknown[]) => Markup {
  let holes: unknown[];
  const result = template(() => {
    let out = `${strings[0]} data-hk="${result.key}"${strings[1]}`;
    for (let i = 0; i < holes.length; i++) out += content(holes[i]) + strings[i + 2]!;
    return out;
  });
  return (...given) => {
    holes = given;
    return result;
  };
}

/** A child, computed where it stands in the template. */
export const slot: (value: unknown) => unknown = computeSlot;

/** One attribute whose value is known only when the code runs. */
export function ssrAttribute(name: string, value: unknown): Markup {
  const computed = computeSlot(value);
  return new Markup(() => attribute(name, computed));
}

/** `innerHTML`: markup as it is given, as the browser would set it. */
export function ssrRaw(value: unknown): Markup {
  const computed = computeSlot(value);
  return new Markup(() => String(read(computed) ?? ''));
}

/** Text inside a `style` or `script`, which is not escaped: only an end tag in it is broken up. */
export function ssrRawText(value: unknown): Markup {
  const computed = computeSlot(value);
  return new Markup(() => rawText(read(computed)));
}

const rawText = (value: unknown): string =>
  Array.isArray(value)
    ? value.map((each) => rawText(read(each))).join('')
    : value == null || typeof value === 'boolean'
      ? ''
      : String(value).replace(/<\/(?=(style|script))/gi, '<\\/');

/**
 * The attributes of an element with a spread. Unless it has children of its own (`own`), also the
 * end of its start tag and the props' children, which the browser inserts by itself.
 */
export function ssrSpread(props: Record<string, unknown>, own: boolean): Markup {
  const children = !own && 'children' in props ? computeSlot(() => props.children) : undefined;
  return new Markup(
    () => attributes(props) + (own ? '' : `${children === undefined ? '' : ' data-ht'}>${content(children)}`),
  );
}

/**
 * The values of resources with a key, for `hydrate`: JSON in a script that never runs, with `<`
 * written as `\u003c` so no text in it can end the script.
 */
function sendData(data: Record<string, unknown>): string {
  if (Object.keys(data).length === 0) return '';
  return `<script type="application/json" data-bs-data>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** One render: what it waits for, the values it sends, and the order its templates are made in. */
interface State {
  pending: Set<PromiseLike<unknown>> | null;
  /** The values of resources with a key, sent with the page. */
  data: Record<string, unknown>;
  /** The templates there are, and whether that changed since they were numbered. */
  made: Set<Markup>;
  stale: boolean;
  /** The memo that runs, and whether that is not its first time, or it is in one of which that is so. */
  memo: Place | undefined;
  late: boolean;
  clock: number;
  hydrateHtml?: boolean | undefined;
}
const start = (pending: State['pending'], hydrateHtml?: boolean): State => ({
  ...{ pending, hydrateHtml, data: {} },
  ...{ made: new Set(), stale: false, memo: undefined, late: false, clock: 0 },
});
let state = start(null);

/** Run `fn` as part of a server render: hooks on, effects off. */
function rendering<T>(current: State, fn: () => T): T {
  const before = [hooks.html, hooks.element, state, serverRender.pending, serverRender.data] as const;
  hooks.html = html;
  hooks.element = element;
  serverRender.pending = current.pending;
  serverRender.data = current.data;
  state = current;
  setServerRendering(placed);
  try {
    return fn();
  } finally {
    setServerRendering(before[0] ? placed : null);
    [hooks.html, hooks.element, state, serverRender.pending, serverRender.data] = before;
  }
}

/**
 * Write `view` until it stops changing: writing it reads its slots, which may settle what a boundary
 * shows (an error reaches its `ErrorBoundary`, a value its `Suspense`) and numbers what is new.
 */
function write(view: unknown, current: State): string {
  const once = () => {
    number(current);
    return content(view);
  };
  let html = once();
  for (let i = 0; i < 5; i++) {
    const again = once();
    if (again === html) break;
    html = again;
  }
  return html;
}

export interface RenderOptions {
  /**
   * Emit `data-hk` markers on `html` templates so `hydrate()` can reuse their server elements. `false` leaves them
   * out of the elements of `Dynamic` too, for a page that no script takes over.
   */
  hydrate?: boolean | undefined;
}

/** The HTML of what `fn` renders now. A `Suspense` still waiting shows its fallback. */
export function renderToString(fn: () => Renderable, options: RenderOptions = {}): string {
  const current = start(null, options.hydrate);
  return rendering(current, () =>
    createRoot((dispose) => {
      try {
        return write(computeSlot(fn()), current) + sendData(current.data);
      } finally {
        dispose();
      }
    }),
  );
}

export interface AsyncOptions extends RenderOptions {
  /** Stop waiting after this many milliseconds and render what is there (default 10 000). */
  timeout?: number;
  /** Optional CSP nonce emitted on the inline swap `<script>` tag in `renderToStream`. */
  nonce?: string | undefined;
}

/**
 * The HTML of what `fn` renders once every resource it starts has settled: `Suspense` boundaries
 * show their content, or an `ErrorBoundary` its fallback. Resources started by what loads (a lazy
 * component, a nested resource) are waited for too.
 */
export async function renderToStringAsync(fn: () => Renderable, options: AsyncOptions = {}): Promise<string> {
  const pending = new Set<PromiseLike<unknown>>();
  const current = start(pending, options.hydrate);
  const deadline = Date.now() + (options.timeout ?? 10_000);
  let dispose!: () => void;
  const view = rendering(current, () =>
    createRoot((done) => {
      dispose = done;
      return computeSlot(fn());
    }),
  );
  try {
    for (;;) {
      // Reading the view makes what is ready, which may start more requests.
      const html = rendering(current, () => write(view, current));
      const left = deadline - Date.now();
      if (pending.size === 0 || left <= 0) return html + sendData(current.data);
      const waiting = [...pending];
      pending.clear();
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.allSettled(waiting),
        new Promise((resolve) => {
          timer = setTimeout(resolve, left);
        }),
      ]);
      clearTimeout(timer);
      // Let what the settled requests scheduled run.
      await Promise.resolve();
    }
  } finally {
    dispose();
  }
}

let streamSeq = 0;

/**
 * Stream the HTML of `fn` as a Web `ReadableStream<string>`: the initial shell (with `Suspense`
 * fallbacks) flushes immediately, and once pending resources settle (or `timeout` ms pass), a
 * self-removing `<template>` swap chunk updates the streamed range in place along with resource
 * data for `hydrate()`.
 */
export function renderToStream(fn: () => Renderable, options: AsyncOptions = {}): ReadableStream<string> {
  let dispose: (() => void) | undefined;
  let cancelled = false;
  return new ReadableStream<string>({
    async start(controller) {
      const pending = new Set<PromiseLike<unknown>>();
      const current = start(pending, options.hydrate);
      const deadline = Date.now() + (options.timeout ?? 10_000);
      const view = rendering(current, () =>
        createRoot((done) => {
          dispose = done;
          return computeSlot(fn());
        }),
      );
      try {
        const shell = rendering(current, () => write(view, current));
        if (pending.size === 0) {
          if (!cancelled) controller.enqueue(shell + sendData(current.data));
          return;
        }
        const id = streamSeq++;
        if (!cancelled) controller.enqueue(`<!--bs:s:${id}-->${shell}<!--bs:e:${id}-->`);
        let settledHtml = shell;
        for (;;) {
          if (cancelled) return;
          const left = deadline - Date.now();
          if (pending.size === 0 || left <= 0) break;
          const waiting = [...pending];
          pending.clear();
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            Promise.allSettled(waiting),
            new Promise((resolve) => {
              timer = setTimeout(resolve, left);
            }),
          ]);
          clearTimeout(timer);
          await Promise.resolve();
          if (cancelled) return;
          settledHtml = rendering(current, () => write(view, current));
        }
        if (!cancelled) {
          const nonceAttr = options.nonce ? ` nonce="${escapeHtml(options.nonce, true)}"` : '';
          const script =
            `<template data-bs-stream="${id}">${settledHtml}</template>` +
            `<script${nonceAttr}>(function(){var s=document.currentScript,t=s.previousElementSibling,w=document.createTreeWalker(document,128),a,b,n;` +
            `while((n=w.nextNode())){if(n.data==='bs:s:${id}')a=n;else if(n.data==='bs:e:${id}')b=n;}` +
            `if(a&&b){while(a.nextSibling&&a.nextSibling!==b)a.nextSibling.remove();b.parentNode.insertBefore(t.content.cloneNode(true),b);a.remove();b.remove();}` +
            `t.remove();s.remove();})()</script>`;
          controller.enqueue(script + sendData(current.data));
        }
      } catch (err) {
        if (!cancelled) controller.error(err);
      } finally {
        dispose?.();
        if (!cancelled) {
          try {
            controller.close();
          } catch {
            // Stream already closed or cancelled.
          }
        }
      }
    },
    cancel() {
      cancelled = true;
      dispose?.();
    },
  });
}
