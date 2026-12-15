# Countries

A search that waits for typing to pause, keeps the old results while the next search runs, offers a retry when it fails, and loads a country's panel only when it is first opened. In JSX, compiled by `@brishstack/compiler` with Vite. The same app [with html templates](../../html/countries/).

From the repository root:

```sh
npm ci
npm run build
npx vite examples/jsx/countries
```

`npm test` and `npm run test:browser` run [its tests](test/app.test.js).
