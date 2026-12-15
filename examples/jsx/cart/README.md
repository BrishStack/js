# Tea shop

A cart kept with `defineStore` and saved across visits, prices in the chosen currency through context, a devtools history to go back to any earlier state, and a checkout dialog in a `Portal`. In JSX, compiled by `@brishstack/compiler` with Vite. The same app [with html templates](../../html/cart/).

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
