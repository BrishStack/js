# Blog

A page rendered on the server and taken over in the browser. A Node server renders the posts to
HTML with `renderToStringAsync`. The browser shows that HTML before any script runs, then `hydrate`
keeps its elements and adds the search and the like buttons. The posts resource has a `key`, so its
value is sent with the page and the browser does not fetch it again. In JSX, compiled by
`@brishstack/compiler`, once for the server and once for the browser.

## Run it

A project of its own: everything it needs is in this folder and in [`package.json`](package.json).

```sh
npm install
npm run dev          # Vite dev server with SSR at http://localhost:2747/
npm run build        # dist/client for the browser, dist/server for the server
npm run preview      # Vite preview server with built SSR at http://localhost:2747/
npm test
npm run test:e2e     # after a build: the page in Chromium, Firefox and WebKit (npx playwright install)
```

Until the `@brishstack` packages are released on npm, run it from a clone of
[the repository](https://github.com/BrishStack/js): there `npm install` at the root links the
packages, and `npm run build` there builds them.

## How it fits together

| File | Does |
|---|---|
| [`src/app.tsx`](src/app.tsx) | The page, the same on both sides |
| [`src/api.ts`](src/api.ts) | The posts: read directly on the server, fetched from `/api/posts` in the browser |
| [`src/entry-server.tsx`](src/entry-server.tsx) | `render()`: the page as HTML, with the posts sent along |
| [`src/entry-client.tsx`](src/entry-client.tsx) | `hydrate`: takes the page over |
| [`vite.config.mjs`](vite.config.mjs) | Vite SSR middleware (`dev` and `preview`): renders the page, `/api/posts` and built files |

`vite build --ssr` compiles the JSX for the server: elements become HTML strings, marked so that
`hydrate` can find them. See [server rendering](../../../docs/server.md).
