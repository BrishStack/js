# People

A table of a thousand people to sort, filter, page through and select from. Rows keep their elements when the order changes. With `html` templates (no JSX compiler), served and built with Vite. The same app [in JSX](../../jsx/grid/).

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
