# Loading data

`resource` loads something and gives you a signal of it. `Suspense` shows a text while it loads, and `ErrorBoundary` one when it fails. Try all three:

```tsx live height=220
import { signal } from '@brishstack/js';
import { ErrorBoundary, resource, Suspense } from '@brishstack/js/async';

// In place of a server. The third tea is not there.
const fetchTea = (id: number) =>
  new Promise<string>((done, fail) =>
    setTimeout(() => (id === 3 ? fail(new Error('This tea is sold out.')) : done(`Tea number ${id}`)), 700),
  );

function Tea(props: { id: number }) {
  const [tea] = resource(() => props.id, fetchTea);
  return <p>{tea()}</p>;
}

export default () => {
  const [id, setId] = signal(1);

  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <div class="grid justify-items-center gap-3">
          <p role="alert">{(error as Error).message}</p>
          <button
            class="btn"
            onClick={() => {
              setId(1);
              reset();
            }}
          >
            Back to the first
          </button>
        </div>
      )}
    >
      <div class="grid justify-items-center gap-3">
        <button class="btn" onClick={() => setId(id() + 1)}>
          Next tea
        </button>
        <Suspense fallback={<p>Loading …</p>}>
          <Tea id={id()} />
        </Suspense>
      </div>
    </ErrorBoundary>
  );
};
```

After a failure, the boundary keeps its fallback until you call `reset`. That makes what is inside anew, and loads again.

All of this comes from `@brishstack/js/async`. An app that does not import it pays nothing. With a server, it looks like this:

```tsx
import { ErrorBoundary, resource, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';

function Profile(props: { id: number }) {
  const [user] = resource(
    () => props.id,
    (id, { signal }) => fetch(`/users/${id}`, { signal }).then((r) => r.json()),
  );
  return <h1>{user()?.name}</h1>;
}

render(
  () => (
    <ErrorBoundary fallback={<p>Something went wrong.</p>}>
      <Suspense fallback={<p>Loading…</p>}>
        <Profile id={1} />
      </Suspense>
    </ErrorBoundary>
  ),
  root,
);
```

In `html` templates the same components are called as functions:
`Suspense({ fallback: 'Loading…', get children() { return Profile(); } })`.

## `resource`

`resource(fetcher)` or `resource(source, fetcher, { initialValue })` returns `[data, { refetch, mutate }]`.

| Read | Value |
|---|---|
| `data()` | The value, `undefined` until there is one. After a failed fetch it throws |
| `data.loading` | A fetch is running |
| `data.error` | Why the last fetch failed |
| `data.state` | `'unresolved'`, `'pending'`, `'ready'`, `'refreshing'` or `'errored'` |

With a `source`, it fetches again whenever the source changes, and not at all while the source is
`false`, `null` or `undefined`. Pass `signal` to `fetch`: a request that is no longer wanted is
aborted, and its answer is ignored either way. `refetch()` fetches again; `mutate(value)` writes the
value and drops the request under way.

The options take `initialValue` (there is a value, so `data()` never suspends) and `key`, which
sends the value with a server-rendered page ([server rendering](server.md#resource-data)).

## `Suspense`

Shows `fallback` while a resource read under it has no value yet. The children are created once and
kept behind the fallback. A refetch keeps the old content on screen. A resource suspends the boundary
above the place that *reads* it: a `memo` made outside the boundary does not. What is behind a fallback
is off the page: a `Portal` there waits too, and so does `onMount` (from `@brishstack/js`; the engine's
own, in `@brishstack/signals`, does not). The fallback is made anew each time it shows.

## `ErrorBoundary`

Catches errors thrown while creating or updating what is under it, a failed resource among them.
`fallback` is something to show, or `(error, reset) => …`; `reset` creates the children anew. It does
not catch errors in event handlers, timers or your own promises.

An error belongs to the scope that made what threw. A `memo` made outside a boundary and read inside it
reports to the boundary around the `memo`.

## `lazy`

```ts
import { lazy } from '@brishstack/js/async';

const Settings = lazy(() => import('./settings.js'));
```

The module's default export is loaded on first use; meanwhile the `Suspense` above shows its
fallback. `Settings.preload()` starts earlier. A failed load reaches the `ErrorBoundary`, and the next
use tries again.

## Not here yet

Transitions: keeping the old screen while a new one loads.

The types use `AbortSignal`, which a TypeScript project gets from its DOM or Node types.
