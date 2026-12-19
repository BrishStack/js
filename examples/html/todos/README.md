# Todos, with `html` templates

A small app written with `html` templates and `@brishstack/store` (no JSX compiler), served and built with Vite.

```
html/todos/
├─ index.html          the page
├─ vite.config.mjs     Vite dev/build/test config
├─ styles.css
├─ src/
│  ├─ main.js          entry point: mounts the app
│  ├─ app.js           puts state and components together
│  ├─ state/todos.js   the store, filters, actions and saving
│  ├─ lib/storage.js   where the todos are kept
│  └─ components/      form, list, item and footer: markup only
└─ test/app.test.js
```

Components import the state they need from `src/state/todos.js`; only that module writes to the
store. The storage is imported from `src/lib/storage.js`.

## Run it

A project of its own: everything it needs is in this folder and in [`package.json`](package.json).

```sh
npm install
npm run dev          # then open http://localhost:2747/
npm run build
npm test
```

Until the `@brishstack` packages are released on npm, run it from a clone of
[the repository](https://github.com/BrishStack/js): there `npm install` at the root links the
packages, and `npm run build` there builds them.
