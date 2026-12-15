# Countries

A search that waits for typing to pause, keeps the old results while the next search runs, offers a retry when it fails, and loads a country's panel only when it is first opened. With `html` templates: the browser runs these files as they are. The same app [in JSX](../../jsx/countries/).

From the repository root:

```sh
npm ci
npm run build
node examples/serve.mjs   # then open http://localhost:4173/examples/html/countries/
```

`npm test` and `npm run test:browser` run [its tests](test/app.test.js).
