# Todos

A small app written with `html` templates and `@brishstack/store`, with no build step of its own:
[`app.js`](app.js) is what the browser runs.

From the repository root:

```sh
npm ci
npm run build                 # the packages
python3 -m http.server 4173   # any static file server will do
```

Open http://localhost:4173/examples/todos/. `npm test` and `npm run test:browser` run
[its tests](app.test.js).

## What writing it showed

| Friction | What would help |
|---|---|
| Passing a live value to a component takes `Show(live({ when: () => … }, { children }))`, and `For` the same. | The compiler's JSX (`<Show when={…}>`) removes this; for `html`, a shorter form is worth designing. |
| Saving to storage needs an `effect` with `JSON.stringify`, plus hand-written loading that survives damaged data. | A `persist` entry in `@brishstack/store`, with a check or migration hook. |
| Actions are loose functions beside the store; nothing stops other code calling `setState` directly. | A `defineStore` helper returning read-only state and named actions. |
| A page without a bundler must map seven module names, two of them internal. | A single-file browser build for no-build pages. |
| `aria-pressed` needs `String(…)`: a boolean is written as a present or absent attribute. | A note in the DOM guide. |
