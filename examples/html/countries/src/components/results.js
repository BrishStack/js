import { For, Show } from '@brishstack/js';
import { resource } from '@brishstack/js/async';
import { html, live } from '@brishstack/web/html';
import { api } from '../api.js';
import { selected, setSelected, term } from '../state/search.js';

/**
 * The countries matching the search. The resource is made here, inside the boundaries,
 * so that the error boundary's reset makes a new one, which searches again.
 */
export function Results() {
  const [countries] = resource(
    () => term().trim() || false,
    (query, { signal }) => api.search(query, { signal }),
  );
  const row = (country) => html`
    <li class=${() => (selected() === country.code ? 'selected' : '')}>
      <button type="button" onClick=${() => setSelected(country.code)}>${country.name}</button>
      <small>${country.region}</small>
    </li>
  `;
  return html`
    ${Show(live({ when: () => countries.state === 'unresolved' }, { children: () => html`<p class="hint">Type a country name.</p>` }))}
    <ul class=${() => (countries.loading ? 'busy' : '')}>
      ${For(live({ each: () => countries() ?? [] }, { children: row }))}
    </ul>
    ${Show(
      live(
        { when: () => countries.state === 'ready' && countries().length === 0 },
        { children: () => html`<p class="hint">No country matches.</p>` },
      ),
    )}
  `;
}
