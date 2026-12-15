import { For, Show } from '@brishstack/js';
import { resource } from '@brishstack/js/async';
import { api, type Country } from '../api.js';
import { selected, setSelected, term } from '../state/search.js';

/**
 * The countries matching the search. The resource is made here, inside the boundaries, so that the
 * error boundary's reset makes a new one, which searches again.
 */
export function Results() {
  const [countries] = resource(
    () => term().trim() || false,
    (query, { signal }) => api.search(query, { signal }),
  );
  return (
    <>
      <Show when={countries.state === 'unresolved'}>
        <p class="hint">Type a country name.</p>
      </Show>
      <ul class={countries.loading ? 'busy' : ''}>
        <For each={countries() ?? []}>
          {(country: Country) => (
            <li class={selected() === country.code ? 'selected' : ''}>
              <button type="button" onClick={() => setSelected(country.code)}>
                {country.name}
              </button>
              <small>{country.region}</small>
            </li>
          )}
        </For>
      </ul>
      <Show when={countries.state === 'ready' && countries()?.length === 0}>
        <p class="hint">No country matches.</p>
      </Show>
    </>
  );
}
