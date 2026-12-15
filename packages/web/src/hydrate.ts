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

/**
 * Take over `container`, which holds what the server rendered for `code`, and keep it up to date as
 * `render` would. Returns `dispose`, which empties the container.
 *
 * Each template takes the server's element with its key: everything the browser computes (text,
 * lists, branches) is taken out first and made again, and an element that does not match its
 * template is made again too, so the page ends as `render` would make it whatever the HTML held.
 * Elements are moved back into place, which reloads an `<iframe>` among them. A resource with a
 * `key` that the server sent starts from its value instead of fetching.
 */
export function hydrate(code: () => Renderable, container: Element): () => void {
  // The values of resources with a key, sent with the page.
  const sent = container.querySelector('script[data-bs-data]');
  serverRender.data = sent ? JSON.parse(sent.textContent!) : null;
  const keyed: Element[] = [];
  for (const el of container.querySelectorAll('[data-hk]')) keyed[Number(el.getAttribute('data-hk'))] = el;
  // Elements the browser fills in by itself, and what was inserted before a marker (up to it).
  for (const el of container.querySelectorAll('[data-ht]')) {
    el.textContent = '';
    el.removeAttribute('data-ht');
  }
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_COMMENT);
  const starts: Comment[] = [];
  while (walker.nextNode())
    if ((walker.currentNode as Comment).data === '[') starts.push(walker.currentNode as Comment);
  for (const start of starts) {
    while (start.nextSibling && start.nextSibling.nodeType !== 8) start.nextSibling.remove();
    start.remove();
  }
  const focused = document.activeElement as HTMLElement | null;
  container.textContent = '';
  let next = 0;
  ssr.claim = (template) => {
    const el = keyed[next++];
    if (!el || !same(el, template)) return undefined;
    el.removeAttribute('data-hk');
    return el;
  };
  try {
    return render(code, container);
  } finally {
    ssr.claim = null;
    serverRender.data = null;
    if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }
}
