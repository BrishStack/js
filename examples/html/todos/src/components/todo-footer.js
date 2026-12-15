import { html } from '@brishstack/web/html';
import { filters, isFilter, setFilter, todos } from '../state/todos.js';

/** How many are left, and the filter buttons. */
export function TodoFooter() {
  const button = (name) => html`
    <button type="button" aria-pressed=${() => String(isFilter(name))} onClick=${() => setFilter(name)}>${name}</button>
  `;

  return html`
    <p data-test="left">${todos.left} left</p>
    <nav>${filters.map(button)}</nav>
  `;
}
