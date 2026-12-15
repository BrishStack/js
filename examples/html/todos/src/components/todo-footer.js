import { html } from '@brishstack/web/html';

/** How many are left, and the filter buttons. */
export function TodoFooter({ left, filters, isFilter, onFilter }) {
  const button = (name) => html`
    <button type="button" aria-pressed=${() => String(isFilter(name))} onClick=${() => onFilter(name)}>${name}</button>
  `;

  return html`
    <p data-test="left">${left} left</p>
    <nav>${filters.map(button)}</nav>
  `;
}
