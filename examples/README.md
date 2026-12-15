# Examples

Grouped by how the markup is written.

| Folder | App | Build step |
|---|---|---|
| [`html/todos`](html/todos/) | Todo list with `html` templates and the store | none: `node examples/serve.mjs` |
| [`jsx/todos`](jsx/todos/) | The same app in JSX | Vite with `@brishstack/compiler` |

`shared/` holds what an app does, as tests that both versions run. Build the packages first
(`npm run build`).
