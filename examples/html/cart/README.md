# Tea shop

A cart kept with `defineStore` and saved across visits, prices in the chosen currency through context, a devtools history to go back to any earlier state, and a checkout dialog in a `Portal`. With `html` templates: the browser runs these files as they are. The same app [in JSX](../../jsx/cart/).

From the repository root:

```sh
npm ci
npm run build
node examples/serve.mjs   # then open http://localhost:4173/examples/html/cart/
```

`npm test` and `npm run test:browser` run [its tests](test/app.test.js).
