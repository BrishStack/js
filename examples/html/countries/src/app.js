import { Show } from '@brishstack/js';
import { ErrorBoundary, lazy, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { Results } from './components/results.js';
import { query, selected, setQuery } from './state/search.js';

const Detail = lazy(() => import('./components/detail.js'));

function Failure(error, reset) {
  return html`
    <p role="alert">
      Could not search: ${error.message}
      <button type="button" onClick=${reset}>Try again</button>
    </p>
  `;
}

function App() {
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
                return Results();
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
                  return Detail();
                },
              }),
          },
        ),
      )}
    </div>
  `;
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root) {
  return render(App, root);
}
