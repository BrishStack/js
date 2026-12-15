# Tea shop

A cart kept with `defineStore` and saved across visits, prices in the chosen currency through context, a devtools history to go back to any earlier state, and a checkout dialog in a `Portal`. With `html` templates: the browser runs these files as they are. The same app [in JSX](../../jsx/cart/).

## Run it

A project of its own: everything it needs is in this folder and in [`package.json`](package.json).

```sh
npm install
npm start            # then open http://localhost:4173/
npm test
```

Until the `@brishstack` packages are released on npm, run it from a clone of
[the repository](https://github.com/BrishStack/js): there `npm install` at the root links the
packages, and `npm run build` there builds them.
