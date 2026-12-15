/**
 * Rendering to an HTML string, on a server or anywhere without a DOM. The same components and
 * `html` templates run as in the browser; while a render runs, the `html` tag, `Dynamic` and `Portal`
 * build markup instead of nodes, and effects and `onMount` do not run.
 */
import { createRoot, memo, untrack } from '@brishstack/signals';
import { setServerRendering } from '@brishstack/signals/internal';
import type { Renderable } from '@brishstack/js';
import { serverRender } from '@brishstack/js/internal';
import { sanitizeUrl } from '../dom/attributes.js';
import { markup } from '../html/parse.js';
import { ssr } from '../ssr.js';

/**
 * Markup, kept apart from text, which is escaped. It is written when the page is, from values that
 * the template's slots computed when it was made (see `computeSlot`).
 */
class Markup {
  constructor(readonly write: () => string) {}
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
  if (URL_NAMES.test(lower)) text = sanitizeUrl(text);
  else if (ANIMATION_NAMES.test(lower) && text.split(';').some((part) => sanitizeUrl(part) !== part)) text = '#';
  return ` ${written}="${escapeHtml(text, true)}"`;
}

/** A props object as attributes, as `spread` would write them. */
function attributes(props: Record<string, unknown>): string {
  let out = '';
  for (const key of Object.keys(props)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out += attribute(key, props[key]);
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
  if (typeof value !== 'function') return value;
  const computed = memo(() => read(value));
  untrack(computed);
  return computed;
}

/** The server's `html`: the same literal, with each slot written as markup. */
function html(strings: TemplateStringsArray, given: unknown[]): Markup {
  let found = prepared.get(strings);
  if (!found) prepared.set(strings, (found = prepare(strings)));
  const values = given.map(computeSlot);
  const { text, names, pattern, slot } = found;
  return new Markup(() =>
    text.replace(pattern, (_, node?: string, named?: string, raw?: string, rcdata?: string) => {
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
    }),
  );
}

/** The server's `Dynamic` with a tag name. */
function element(tag: string, props: Record<string, unknown>): Markup {
  // As in the browser: never a script, whatever the name says.
  if (/^(\w+:)?script$/i.test(tag)) return new Markup(() => '');
  return new Markup(() => {
    const open = `<${tag}${attributes(props)}>`;
    return VOID.test(tag) ? open : `${open}${content(props.children)}</${tag}>`;
  });
}

/** Run `fn` as part of a server render: hooks on, effects off. */
function rendering<T>(pending: Set<PromiseLike<unknown>> | null, fn: () => T): T {
  const before = [ssr.html, ssr.element, serverRender.pending] as const;
  ssr.html = html;
  ssr.element = element;
  serverRender.pending = pending;
  setServerRendering(true);
  try {
    return fn();
  } finally {
    setServerRendering(before[0] !== null);
    [ssr.html, ssr.element, serverRender.pending] = before;
  }
}

/**
 * Write `view` until it stops changing: writing it reads its slots, which may settle what a boundary
 * shows (an error reaches its `ErrorBoundary`, a value its `Suspense`).
 */
function write(view: unknown): string {
  let html = content(view);
  for (let i = 0; i < 5; i++) {
    const again = content(view);
    if (again === html) break;
    html = again;
  }
  return html;
}

/** The HTML of what `fn` renders now. A `Suspense` still waiting shows its fallback. */
export function renderToString(fn: () => Renderable): string {
  return rendering(null, () =>
    createRoot((dispose) => {
      try {
        return write(fn());
      } finally {
        dispose();
      }
    }),
  );
}

export interface AsyncOptions {
  /** Stop waiting after this many milliseconds and render what is there (default 10 000). */
  timeout?: number;
}

/**
 * The HTML of what `fn` renders once every resource it starts has settled: `Suspense` boundaries
 * show their content, or an `ErrorBoundary` its fallback. Resources started by what loads (a lazy
 * component, a nested resource) are waited for too.
 */
export async function renderToStringAsync(fn: () => Renderable, options: AsyncOptions = {}): Promise<string> {
  const pending = new Set<PromiseLike<unknown>>();
  const deadline = Date.now() + (options.timeout ?? 10_000);
  let dispose!: () => void;
  const view = rendering(pending, () =>
    createRoot((done) => {
      dispose = done;
      return fn();
    }),
  );
  try {
    for (;;) {
      // Reading the view makes what is ready, which may start more requests.
      const html = rendering(pending, () => write(view));
      const left = deadline - Date.now();
      if (pending.size === 0 || left <= 0) return html;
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
