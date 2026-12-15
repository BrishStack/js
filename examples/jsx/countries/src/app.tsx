import { Show } from '@brishstack/js';
import { ErrorBoundary, lazy, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { Results } from './components/results.js';
import { query, selected, setQuery } from './state/search.js';

const Detail = lazy(() => import('./components/detail.js'));

function App() {
  return (
    <>
      <h1>Countries</h1>
      <label>
        Search
        <input
          type="search"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          placeholder="Try “an” or “error”"
        />
      </label>
      <div class="columns">
        <section>
          <ErrorBoundary
            fallback={(error, reset) => (
              <p role="alert">
                Could not search: {(error as Error).message}
                <button type="button" onClick={reset}>
                  Try again
                </button>
              </p>
            )}
          >
            <Suspense fallback={<p class="hint">Searching…</p>}>
              <Results />
            </Suspense>
          </ErrorBoundary>
        </section>
        <Show when={selected()}>
          <Suspense fallback={<p class="hint">Loading the country…</p>}>
            <Detail />
          </Suspense>
        </Show>
      </div>
    </>
  );
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
