import { Show, signal } from '@brishstack/js';
import { ErrorBoundary, lazy, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import type { Api } from './api.js';
import { Results } from './components/results.js';
import { debounced } from './lib/debounce.js';

const Detail = lazy(() => import('./components/detail.js'));

function App(props: { api: Api; delay: number }) {
  const [query, setQuery] = signal('');
  const term = debounced(query, props.delay);
  const [selected, setSelected] = signal<string | null>(null);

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
              <Results api={props.api} term={term} selected={selected()} onSelect={setSelected} />
            </Suspense>
          </ErrorBoundary>
        </section>
        <Show when={selected()}>
          {(code) => (
            <Suspense fallback={<p class="hint">Loading the country…</p>}>
              <Detail api={props.api} code={code()} />
            </Suspense>
          )}
        </Show>
      </div>
    </>
  );
}

/** Render the app into `root`. `delay` is how long typing must pause before a search. */
export function mount(root: Element, options: { api: Api; delay?: number }) {
  return render(() => <App api={options.api} delay={options.delay ?? 250} />, root);
}
