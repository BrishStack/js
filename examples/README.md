# Examples

Each app is written with `html` templates (no JSX compiler) and/or in JSX, all served and built with Vite.
Each folder is a project of its own, with its own `package.json`, scripts, source, styles and tests:
copy one anywhere and it runs.

| App | Shows | Styling | `html` | JSX |
|---|---|---|---|---|
| Todos | stores, `For`, saving with `persisted` | Vanilla CSS | [html/todos](html/todos/) | [jsx/todos](jsx/todos/) |
| Countries | a debounced search: `resource`, `Suspense`, `ErrorBoundary` with retry, abort, `lazy` | Vanilla CSS (`html`) / `@brishstack/css` (`jsx`) | [html/countries](html/countries/) | [jsx/countries](jsx/countries/) |
| Tea shop | `defineStore`, derived values, devtools with time travel, a `Portal` dialog | Vanilla CSS (`html`) / `@brishstack/css` (`jsx`) | [html/cart](html/cart/) | [jsx/cart](jsx/cart/) |
| Sign up | every kind of input, validation, an async name check, `asyncAction` | Vanilla CSS (`html`) / `@brishstack/css` (`jsx`) | [html/signup](html/signup/) | [jsx/signup](jsx/signup/) |
| People | sorting, filtering, paging and selection over a thousand rows | Vanilla CSS | [html/grid](html/grid/) | [jsx/grid](jsx/grid/) |
| Blog | rendered on a Node server and hydrated, its posts sent with the page (`resource` `key`) | Vanilla CSS | | [jsx/blog](jsx/blog/) |
| Pomodoro | focus timer, `effect` + `onCleanup`, SVG progress ring, `persisted` history, auto light/dark | Vanilla CSS | [html/pomodoro](html/pomodoro/) | |
| Notes | markdown scratchpad, safe DOM preview (no `innerHTML`), tags, search, pinning | Vanilla CSS | | [jsx/notes](jsx/notes/) |
| Expenses | budget tracker, category breakdown, derived totals, class-based dark mode toggle | `@brishstack/css` Vite | [html/expenses](html/expenses/) | |
| Kanban | task board, drag-and-drop, native `<dialog>` edit modal, `bx()` merging, `@theme`/`@components` | `@brishstack/css` Vite | | [jsx/kanban](jsx/kanban/) |

## Running one

In its folder:

```sh
npm install
npm run dev                  # serves the page at http://localhost:2747/
npm run build
npm run build && npm run preview   # the server-rendered blog: http://localhost:2747/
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
- **Every example uses Vite.** `npm run dev` serves the app at `http://localhost:2747/`, `npm run build`
  bundles it for production, and `npm test` runs its Vitest suite in happy-dom.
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
