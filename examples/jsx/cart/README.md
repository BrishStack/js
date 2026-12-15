# Tea shop

A cart kept with `defineStore` and saved across visits, prices in the chosen currency through context, a devtools history to go back to any earlier state, and a checkout dialog in a `Portal`. In JSX, compiled by `@brishstack/compiler` with Vite. The same app [with html templates](../../html/cart/).

From the repository root:

```sh
npm ci
npm run build
npx vite examples/jsx/cart
```

`npm test` and `npm run test:browser` run [its tests](test/app.test.js).
