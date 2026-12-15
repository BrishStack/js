# Examples

Each app is written twice, with `html` templates (no build step) and in JSX (compiled with Vite).
Each one stands alone, with its own source, styles and tests.

| App | Shows | `html` | JSX |
|---|---|---|---|
| Todos | stores, `For`, saving with `persisted` | [html/todos](html/todos/) | [jsx/todos](jsx/todos/) |
| Countries | a debounced search: `resource`, `Suspense`, `ErrorBoundary` with retry, abort, `lazy` | [html/countries](html/countries/) | [jsx/countries](jsx/countries/) |
| Tea shop | `defineStore`, derived values, devtools with time travel, context, `Portal` | [html/cart](html/cart/) | [jsx/cart](jsx/cart/) |
| Sign up | every kind of input, validation, an async name check, `asyncAction` | [html/signup](html/signup/) | [jsx/signup](jsx/signup/) |
| People | sorting, filtering, paging and selection over a thousand rows | [html/grid](html/grid/) | [jsx/grid](jsx/grid/) |

Build the packages first (`npm run build`), then:

```sh
node examples/serve.mjs            # html: open http://localhost:4173/examples/html/<app>/
npx vite examples/jsx/<app>        # JSX
```

`npm test` and `npm run test:browser` run every example's tests.

## What writing them showed

| Found | What happened |
|---|---|
| `Show(live({ when }, { children: () => Suspense(…) }))` rebuilt the `Suspense` whenever it changed, fetching twice and staying on its fallback | Fixed in `@brishstack/js` |
| The development switch used a `#env` import, which an import map cannot resolve: no `html` page loaded | Fixed in `@brishstack/signals`; `check:packed` now catches it |
| Nesting boundaries in `html` takes a getter per level (`get children() { … }`) | Reads far better in JSX; a shorter `html` form is worth designing |
| For a retry to fetch again, the resource has to be made inside the `ErrorBoundary` | Noted in the countries example; worth saying in the async guide |
| `For` keeps rows by identity: derived objects are rebuilt rows | The cart lists the store's items, not joined copies |
| An action that calls another action inside `defineStore` is not logged by devtools | Call the setter, or accept the shorter log |
| A form whose validation needs a resource, and a resource that needs a form value, depend on each other | The signup example keeps the name in a signal of its own |
| A page without a bundler maps ten module names | A single-file browser build is still wanted |
