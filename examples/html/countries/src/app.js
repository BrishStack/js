import { Show, signal } from '@brishstack/js';
import { ErrorBoundary, lazy, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { Results } from './components/results.js';
import { debounced } from './lib/debounce.js';

const Detail = lazy(() => import('./components/detail.js'));

function Failure(error, reset) {
  return html`
    <p role="alert">
      Could not search: ${error.message}
      <button type="button" onClick=${reset}>Try again</button>
    </p>
  `;
}

function App({ api, delay }) {
  const [query, setQuery] = signal('');
  const term = debounced(query, delay);
  const [selected, setSelected] = signal(null);

  return html`
    <h1>Countries</h1>
    <label>
      Search
      <input type="search" value=${query} onInput=${(e) => setQuery(e.currentTarget.value)} placeholder="Try “an” or “error”" />
    </label>
    <div class="columns">
      <section>
        ${ErrorBoundary({
          fallback: Failure,
          get children() {
            return Suspense({
              fallback: html`<p class="hint">Searching…</p>`,
              get children() {
                return Results({ api, term, selected, onSelect: setSelected });
              },
            });
          },
        })}
      </section>
      ${Show(
        live(
          { when: selected },
          {
            children: () =>
              Suspense({
                fallback: html`<p class="hint">Loading the country…</p>`,
                get children() {
                  return Detail({ api, code: selected });
                },
              }),
          },
        ),
      )}
    </div>
  `;
}

/** Render the app into `root`. `delay` is how long typing must pause before a search. */
export function mount(root, { api, delay = 250 }) {
  return render(() => App({ api, delay }), root);
}
