# Countries

A search that waits for typing to pause, keeps the old results while the next search runs, offers a retry when it fails, and loads a country's panel only when it is first opened. In JSX, compiled by `@brishstack/compiler` with Vite. The same app [with html templates](../../html/countries/).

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
