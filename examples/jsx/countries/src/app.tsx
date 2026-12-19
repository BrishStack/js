import { Show } from '@brishstack/js';
import { ErrorBoundary, lazy, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { Results } from './components/results.js';
import { query, selected, setQuery } from './state/search.js';

const Detail = lazy(() => import('./components/detail.js'));

function App() {
  return (
    <div class="grid gap-6">
      <header class="grid gap-1 border-b border-slate-200 pb-4">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900">Countries</h1>
        <p class="text-sm text-slate-500">Debounced async search with Suspense, ErrorBoundary &amp; @brishstack/css.</p>
      </header>

      <label class="grid gap-1.5 max-w-md">
        <span class="label text-xs font-semibold uppercase tracking-wide text-slate-600">Search</span>
        <input
          type="search"
          class="input bg-white border-slate-300 shadow-xs w-full"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          placeholder="Try “an” or “error”"
        />
      </label>

      <div class="columns grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <section class="md:col-span-7 card bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <ErrorBoundary
            fallback={(error, reset) => (
              <div role="alert" class="alert alert-danger flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>Could not search: {(error as Error).message}</span>
                <button type="button" class="btn btn-sm btn-outline bg-white" onClick={reset}>
                  Try again
                </button>
              </div>
            )}
          >
            <Suspense
              fallback={
                <p class="hint flex items-center gap-2 text-sm text-slate-500 py-4">
                  <span class="spinner" aria-hidden="true" />
                  Searching…
                </p>
              }
            >
              <Results />
            </Suspense>
          </ErrorBoundary>
        </section>
        <Show when={selected()}>
          <div class="md:col-span-5">
            <Suspense
              fallback={
                <div class="card bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                  <p class="hint flex items-center gap-2 text-sm text-slate-500">
                    <span class="spinner" aria-hidden="true" />
                    Loading the country…
                  </p>
                </div>
              }
            >
              <Detail />
            </Suspense>
          </div>
        </Show>
      </div>
    </div>
  );
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
