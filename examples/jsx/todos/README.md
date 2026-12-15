# Todos, in JSX

The same app as [the `html` todos](../../html/todos/), written in JSX and compiled by
[`@brishstack/compiler`](../../../docs/compiler.md) with Vite. Compare the two folders to see what the
compiler changes: live values are called (`{todo.text}`, `todos.visible()`) instead of passed as
functions, and components take props directly.

From the repository root:

```sh
npm ci
npm run build
npx vite examples/jsx/todos
```
