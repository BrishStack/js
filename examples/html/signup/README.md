# Sign up

A form with text, select, radio and checkbox inputs; errors that show once a field has been left; a name check that waits for typing to pause; and a submit that can fail. With `html` templates: the browser runs these files as they are. The same app [in JSX](../../jsx/signup/).

From the repository root:

```sh
npm ci
npm run build
node examples/serve.mjs   # then open http://localhost:4173/examples/html/signup/
```

`npm test` and `npm run test:browser` run [its tests](test/app.test.js).
