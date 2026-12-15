import { type Accessor, For, Show } from '@brishstack/js';
import { resource } from '@brishstack/js/async';
import type { Api, Country } from '../api.js';

/**
 * The countries matching `term`. The resource is made here, inside the boundaries, so that the error
 * boundary's reset makes a new one, which searches again.
 */
export function Results(props: {
  api: Api;
  term: Accessor<string>;
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  const [countries] = resource(
    () => props.term().trim() || false,
    (query, { signal }) => props.api.search(query, { signal }),
  );
  return (
    <>
      <Show when={countries.state === 'unresolved'}>
        <p class="hint">Type a country name.</p>
      </Show>
      <ul class={countries.loading ? 'busy' : ''}>
        <For each={countries() ?? []}>
          {(country: Country) => (
            <li class={props.selected === country.code ? 'selected' : ''}>
              <button type="button" onClick={() => props.onSelect(country.code)}>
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
