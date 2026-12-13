import { onCleanup } from '../reactive/owner.js';
import { renderEffect } from '../reactive/signal.js';
import { insert } from '../web/insert.js';
import type { Renderable } from '../web/types.js';
import { live } from './show.js';

/**
 * Render `children` into a `<div data-bs-portal>` at the end of `mount` (`document.body` without
 * one), until the current owner is disposed; a new `mount` moves it. Context follows the component
 * tree, and so do delegated events: they bubble on from where the Portal was placed. Listeners
 * added to the element itself (`on:name`) see the DOM tree.
 */
export function Portal(props: { mount?: Node | undefined; children: Renderable }): Renderable {
  // Returned in the Portal's place: its parent is where delegated events go on to.
  const marker = document.createTextNode('');
  const wrapper = document.createElement('div') as HTMLDivElement & { _$host?: Node };
  wrapper.setAttribute('data-bs-portal', '');
  wrapper._$host = marker;
  insert(
    wrapper,
    live(() => props.children),
  );
  renderEffect(() => {
    const mount = props.mount || document.body;
    // Appending again would take the focus from inside.
    if (wrapper.parentNode !== mount) mount.appendChild(wrapper);
  });
  onCleanup(() => wrapper.remove());
  return marker;
}
