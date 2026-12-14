# Todos

A small app written with `html` templates and `@brishstack/store`, with no build step of its own:
the browser runs these files as they are.

```
todos/
├─ index.html          the page and its import map
├─ styles.css
├─ src/
│  ├─ main.js          entry point: mounts the app
│  ├─ app.js           puts state and components together
│  ├─ state/todos.js   the store, filters and every action
│  ├─ components/      form, list, item and footer: markup only
│  └─ lib/storage.js   loading and saving
└─ test/app.test.js
```

State flows down as accessors and props; changes go back up through `onAdd`, `onToggle`, `onRemove`
and `onFilter`. Only `state/todos.js` writes to the store.

From the repository root:

```sh
npm ci
npm run build                 # the packages
node examples/serve.mjs       # then open the address it prints
```

A page without a bundler asks for dozens of modules at once. `python3 -m http.server` drops some of
those requests now and then, which leaves the page blank.

`npm test` and `npm run test:browser` run
[its tests](test/app.test.js).

## What writing it showed

| Friction | What would help |
|---|---|
| Passing a live value to a component takes `Show(live({ when: () => … }, { children }))`, and `For` the same. | The compiler's JSX (`<Show when={…}>`) removes this; for `html`, a shorter form is worth designing. |
| Saving to storage needs an `effect` with `JSON.stringify`, plus hand-written loading that survives damaged data. | A `persist` entry in `@brishstack/store`, with a check or migration hook. |
| Actions are loose functions beside the store; nothing stops other code calling `setState` directly. | A `defineStore` helper returning read-only state and named actions. |
| A page without a bundler must map seven module names, two of them internal. | A single-file browser build for no-build pages. |
| `aria-pressed` needs `String(…)`: a boolean is written as a present or absent attribute. | A note in the DOM guide. |
