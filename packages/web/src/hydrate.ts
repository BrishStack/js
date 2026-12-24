/**
 * Hydration: the browser takes over HTML that `@brishstack/web/server` rendered, instead of
 * building the page again. Its elements stay (and with them what a user typed, and the focus);
 * listeners, effects and what changes are added to them.
 */
import type { Renderable } from '@brishstack/js';
import { serverRender } from '@brishstack/js/internal';
import { render } from './dom/render.js';
import { ssr } from './ssr.js';

/** True when `a` and `b` have the same nodes and text, attributes aside. */
function same(a: Node, b: Node): boolean {
  if (a.nodeName !== b.nodeName || a.nodeValue !== b.nodeValue || a.childNodes.length !== b.childNodes.length) {
    return false;
  }
  for (let i = 0; i < a.childNodes.length; i++) if (!same(a.childNodes[i]!, b.childNodes[i]!)) return false;
  return true;
}

const isLook = (name: string) => name === 'class' || name === 'style';

/** Give `el` the attributes of `like`, for the names that `ours` picks. */
function level(el: Element, like: Element, ours: (name: string) => boolean): void {
  for (const attribute of [...el.attributes])
    if (ours(attribute.localName) && like.getAttribute(attribute.name) !== attribute.value)
      el.removeAttributeNode(attribute);
  for (const attribute of like.attributes)
    if (ours(attribute.localName) && !el.hasAttribute(attribute.name))
      el.setAttributeNode(attribute.cloneNode() as Attr);
}

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Entry = string | boolean | string[];

const isSelect = (field: Field): field is HTMLSelectElement => field.localName === 'select';
const isChecked = (field: Field): field is HTMLInputElement => /^(checkbox|radio)$/.test(field.type);

/** What a field holds now. */
const entry = (field: Field): Entry =>
  isSelect(field)
    ? [...field.selectedOptions].map((option) => option.value)
    : isChecked(field)
      ? field.checked
      : field.value;

/** What it holds when nobody has touched it. */
function untouched(field: Field): Entry {
  const form = document.createElement('form');
  const copy = form.appendChild(field.cloneNode(true) as Field);
  form.reset();
  return entry(copy);
}

function enter(field: Field, value: Entry): void {
  if (isSelect(field)) {
    for (const option of field.options) {
      const chosen = (value as string[]).includes(option.value);
      if (chosen || field.multiple) option.selected = chosen;
    }
  } else if (isChecked(field)) field.checked = value as boolean;
  else field.value = value as string;
}

const equal = (a: Entry, b: Entry) => String(a) === String(b);
/** What tells one field from another. An `id` may be made anew in the browser (`createUniqueId`). */
const nameOf = (field: Field) => [field.name || field.id, field.type].join();

/**
 * Take over `container`, which holds what the server rendered for `code`, and keep it up to date as
 * `render` would. Returns `dispose`, which empties the container.
 *
 * Each template takes the server's element with its key: everything the browser computes (text,
 * lists, branches) is taken out first and made again, and an element that does not match its
 * template is made again too, so the page ends as `render` would make it whatever the HTML held.
 * Elements are moved back into place, which reloads an `<iframe>` among them. A resource with a
 * `key` that the server sent starts from its value instead of fetching.
 *
 * What someone entered in a field before this ran stays, and the app hears of it now, as an `input`
 * and a `change` event.
 */
export function hydrate(code: () => Renderable, container: Element): () => void {
  // All of this is read before anything is taken out: that changes the focus, and what a select has chosen.
  const focused = document.activeElement as HTMLInputElement | null;
  const { selectionStart: from, selectionEnd: to, selectionDirection: direction } = focused ?? {};
  const entered = [...container.querySelectorAll<Field>('input,textarea,select')]
    .map((field) => ({ field, value: entry(field), name: nameOf(field) }))
    .filter(({ field, value }) => !equal(value, untouched(field)));
  // The values of resources with a key, sent with the page.
  const sent = container.querySelector('script[data-bs-data]');
  serverRender.data = sent ? JSON.parse(sent.textContent!) : null;
  const keyed: Element[] = [];
  for (const el of container.querySelectorAll('[data-hk]')) keyed[Number(el.getAttribute('data-hk'))] = el;
  const filled = container.querySelectorAll('[data-ht]');
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_COMMENT);
  const starts: Comment[] = [];
  while (walker.nextNode())
    if ((walker.currentNode as Comment).data === '[') starts.push(walker.currentNode as Comment);
  // Elements the browser fills in by itself, and what was inserted before a marker (up to it).
  for (const el of filled) {
    el.textContent = '';
    el.removeAttribute('data-ht');
  }
  for (const start of starts) {
    while (start.nextSibling && start.nextSibling.nodeType !== 8) start.nextSibling.remove();
    start.remove();
  }
  container.textContent = '';
  // Each element taken over, with the one of its template, and what is written to it from here on. The
  // helpers skip a value that is absent from the start, so what the server alone had would stay.
  const pairs: [Element, Element][] = [];
  const observer = new MutationObserver(() => {});
  let next = 0;
  ssr.claim = (template) => {
    const el = keyed[next++];
    if (!el || !same(el, template)) return undefined;
    el.removeAttribute('data-hk');
    const likes = [template as Element, ...(template as Element).querySelectorAll('*')];
    [el, ...el.querySelectorAll('*')].forEach((each, i) => {
      // A custom element writes its own.
      if (each.localName.includes('-')) return;
      pairs.push([each, likes[i]!]);
      // Not told of when they are set to what they were.
      level(each, likes[i]!, isLook);
    });
    observer.observe(el, { attributes: true, subtree: true });
    return el;
  };
  let dispose: () => void;
  try {
    dispose = render(code, container);
  } finally {
    ssr.claim = undefined;
    serverRender.data = null;
  }
  const written = new Map<Node, Set<string>>();
  for (const { target, attributeName } of observer.takeRecords()) {
    if (!written.has(target)) written.set(target, new Set());
    written.get(target)!.add(attributeName!);
  }
  observer.disconnect();
  for (const [el, like] of pairs) {
    // `open` is what someone opened.
    level(el, like, (name) => name !== 'open' && !isLook(name) && !written.get(el)?.has(name));
  }

  const kept = entered.filter(({ field, value, name }) => {
    if (!container.contains(field)) return false;
    const fits = nameOf(field) === name;
    if (fits && field.type !== 'file') enter(field, value);
    // Now another field: what someone typed must not end up in it.
    else if (!fits && equal(entry(field), value)) enter(field, untouched(field));
    return fits;
  });
  if (focused && container.contains(focused) && document.activeElement !== focused) {
    // Measured first: Safari scrolls to the top otherwise.
    focused.getBoundingClientRect();
    focused.focus({ preventScroll: true });
    if (from != null) focused.setSelectionRange(from, to!, direction!);
  }
  for (const { field } of kept) {
    if (field.type === 'radio' && !entry(field)) continue;
    for (const type of ['input', 'change'])
      if (container.contains(field)) field.dispatchEvent(new Event(type, { bubbles: true }));
  }
  return dispose;
}
