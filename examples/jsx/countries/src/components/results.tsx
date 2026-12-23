import { bx } from '@brishstack/css/merge';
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
        <p class="hint empty py-6 text-sm text-steel-500">Type a country name.</p>
      </Show>
      <ul class={bx('divide-y divide-steel-100', countries.loading && 'busy opacity-60 transition-opacity')}>
        <For each={countries() ?? []}>
          {(country: Country) => (
            <li
              class={bx(
                'flex items-center justify-between gap-3 px-2 py-2.5 rounded-lg transition-colors',
                selected() === country.code ? 'selected bg-cobalt-50' : 'hover:bg-steel-50',
              )}
            >
              <button
                type="button"
                class={bx(
                  'btn btn-ghost btn-sm font-semibold px-2',
                  selected() === country.code ? 'text-cobalt-700' : 'text-steel-900',
                )}
                onClick={() => setSelected(country.code)}
              >
                {country.name}
              </button>
              <small class="badge badge-outline text-xs">{country.region}</small>
            </li>
          )}
        </For>
      </ul>
      <Show when={countries.state === 'ready' && countries()?.length === 0}>
        <p class="hint empty py-6 text-sm text-steel-500">No country matches.</p>
      </Show>
    </>
  );
}
