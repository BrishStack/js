# Todos, in JSX

The same app as [the `html` todos](../../html/todos/), written in JSX and compiled by
[`@brishstack/compiler`](../../../docs/compiler.md) with Vite. Compare the two folders to see what the
compiler changes: live values are called (`{todo.text}`, `todos.visible()`) instead of passed as
functions, and components take props directly.

## Run it

A project of its own: everything it needs is in this folder and in [`package.json`](package.json).

```sh
npm install
npm run dev          # then open the address it prints
npm run build        # a production build in dist/
npm test
```

Until the `@brishstack` packages are released on npm, run it from a clone of
[the repository](https://github.com/BrishStack/js): there `npm install` at the root links the
packages, and `npm run build` there builds them.
