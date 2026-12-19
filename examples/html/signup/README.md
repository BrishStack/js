# Sign up

A form with text, select, radio and checkbox inputs; errors that show once a field has been left; a name check that waits for typing to pause; and a submit that can fail. With `html` templates (no JSX compiler), served and built with Vite. The same app [in JSX](../../jsx/signup/).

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
