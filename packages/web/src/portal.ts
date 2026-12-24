import { onCleanup, renderEffect, untrack, useContext } from '@brishstack/signals';
import { HOST } from './dom/events.js';
import { ssr } from './ssr.js';
import { insert } from './dom/insert.js';
import type { Renderable } from '@brishstack/js';
import { BoundaryContext, live } from '@brishstack/js/internal';

/**
 * Render `children` into a `<div data-bs-portal>` at the end of `mount` (`document.body` without
 * one), until the current owner is disposed; a new `mount` moves it. Context follows the component
 * tree, and so do delegated events: they bubble on from where the Portal was placed. Listeners
 * added to the element itself (`on:name`) see the DOM tree.
 *
 * Delegated handlers do not run for content in a closed shadow root, and a `mount` in another
 * document needs `delegateEvents(names, doc)`. The wrapper is HTML, so an SVG `mount` renders nothing.
 */
export function Portal(props: { mount?: Node | undefined; children: Renderable }): Renderable {
  // Its content belongs elsewhere on the page: on a server, it is left out.
  if (ssr.html) return undefined;
  // Returned in the Portal's place: its parent is where delegated events go on to.
  const marker = document.createTextNode('');
  const wrapper = document.createElement('div') as HTMLDivElement & { [HOST]?: Node };
  wrapper.setAttribute('data-bs-portal', '');
  wrapper[HOST] = marker;
  // Rendered in the browser only: hydration has no server elements for it.
  const claim = ssr.claim;
  ssr.claim = undefined;
  insert(
    wrapper,
    live(() => props.children),
  );
  ssr.claim = claim;
  // Under a `<Suspense>` that is waiting, this is not on the page either.
  const boundary = useContext(BoundaryContext);
  renderEffect(() => {
    if (boundary?.suspended()) {
      untrack(() => wrapper.remove());
      return;
    }
    const mount = props.mount || document.body;
    if (!mount) throw new Error('@brishstack/js: <Portal> needs document.body: render later, or pass mount.');
    // Appending again would take the focus from inside. Moving runs handlers at once (blur, custom
    // elements): what they read must not subscribe this effect.
    if (wrapper.parentNode !== mount) untrack(() => mount.appendChild(wrapper));
  });
  onCleanup(() => wrapper.remove());
  return marker;
}
