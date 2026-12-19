# Examples

Each app is written twice, with `html` templates (no build step) and in JSX (compiled with Vite).
Each folder is a project of its own, with its own `package.json`, scripts, source, styles and tests:
copy one anywhere and it runs.

| App | Shows | `html` | JSX |
|---|---|---|---|
| Todos | stores, `For`, saving with `persisted` | [html/todos](html/todos/) | [jsx/todos](jsx/todos/) |
| Countries | a debounced search: `resource`, `Suspense`, `ErrorBoundary` with retry, abort, `lazy` | [html/countries](html/countries/) | [jsx/countries](jsx/countries/) |
| Tea shop | `defineStore`, derived values, devtools with time travel, a `Portal` dialog | [html/cart](html/cart/) | [jsx/cart](jsx/cart/) |
| Sign up | every kind of input, validation, an async name check, `asyncAction` | [html/signup](html/signup/) | [jsx/signup](jsx/signup/) |
| People | sorting, filtering, paging and selection over a thousand rows | [html/grid](html/grid/) | [jsx/grid](jsx/grid/) |
| Blog | rendered on a Node server and hydrated, its posts sent with the page (`resource` `key`) | | [jsx/blog](jsx/blog/) |

## Running one

In its folder:

```sh
npm install
npm start          # html examples: serves the page at http://localhost:2747/
npm run dev        # JSX examples: Vite's dev server
npm run build && npm start   # the server-rendered blog: http://localhost:2747/
npm test
```

Until the `@brishstack` packages are released on npm, run them from a clone of this repository:
`npm install` at its root links the packages into every example, and `npm run build` there builds
them. After a release, a copied folder installs them from npm.

## How they are built

- **State lives in modules.** Each app keeps its stores and signals in `src/state/`. A component
  imports what it needs, and so do the state modules themselves: the server (`src/api.js`), the
  storage (`src/lib/storage.js`) and settings such as the search delay (`src/config.js`).
  `mount(root)` only places the app.
- **State that one component alone uses stays in it**, such as whether the cart's history panel
  is open.
- **An `html` example serves itself.** Its `serve.mjs` sends the page and, under `/node_modules/`,
  the files of the packages it depends on, wherever npm installed them; the page's import map names
  them.
- **Tests replace modules, not arguments.** Each test file swaps the server, storage or settings
  with `vi.mock`, and loads the app anew for each test with `vi.resetModules()`. The tests run in
  happy-dom, because real browsers keep modules between tests.

## What writing them showed

| Found | What happened |
|---|---|
| `Show(live({ when }, { children: () => Suspense(…) }))` rebuilt the `Suspense` whenever it changed, fetching twice and staying on its fallback | Fixed in `@brishstack/js` |
| The development switch used a `#env` import, which an import map cannot resolve: no `html` page loaded | Fixed in `@brishstack/signals`; `check:packed` now catches it |
| Nesting boundaries in `html` takes a getter per level (`get children() { … }`) | Reads far better in JSX; a shorter `html` form is worth designing |
| For a retry to fetch again, the resource has to be made inside the `ErrorBoundary` | Noted in the countries example; worth saying in the async guide |
| `For` keeps rows by identity: derived objects are rebuilt rows | The cart lists the store's items, not joined copies |
| An action that calls another action inside `defineStore` is not logged by devtools | Call the setter, or accept the shorter log |
| A form whose validation needs a resource, and a resource that needs a form value, depend on each other | With the state in modules the name check reads the form's value directly: no extra signal |
| A page without a bundler maps ten module names | A single-file browser build is still wanted |
