# Server rendering

The same components can also give you HTML as a text, on a server or in a script. A visitor then sees the page before any script has run, and search engines can read it.

You do not always need it. An app with a sign-in in front works well as files only, and that is much simpler.

This is all of it, with nothing but `@brishstack/web` installed:

```js page.js
import { html } from '@brishstack/web/html';
import { renderToString } from '@brishstack/web/server';

const Shop = (props) => html`<h1>${props.name}</h1>`;

console.log(renderToString(() => Shop({ name: 'Leaf & Co' })));
// <h1>Leaf &amp; Co</h1>
```

Run it with `node page.js`. Values are escaped by themselves, so what a visitor wrote cannot become markup.

There are two halves, and you can stop after the first:

1. **Draw** the page on the server. It can be read, but no button works.
2. **[Hydrate](#hydration)** it in the browser. The script takes over the elements that are there, and the page works.

Do you want to build one from start to finish, with pages and data? [Draw pages on a server](https://docs.brishstack.com/guides/server) does that. The rest of this page is to look things up.

## The functions

```js
import { renderToString, renderToStringAsync } from '@brishstack/web/server';
import { App } from './App.js';

const page = renderToString(() => App());           // what is ready now
const full = await renderToStringAsync(() => App()); // after every resource has settled
```

| Function | Returns |
|---|---|
| `renderToString(fn, { hydrate? })` | The HTML now. A `Suspense` still waiting shows its fallback. Pass `{ hydrate: true }` to emit `data-hk` markers on `html` templates for hydration |
| `renderToStringAsync(fn, { timeout, hydrate? })` | The HTML once every resource `fn` started has settled, lazy components and resources they start included. After `timeout` ms (default 10 000) it renders what is there |
| `renderToStream(fn, { timeout, hydrate? })` | A Web `ReadableStream<string>` that flushes the initial shell (with `Suspense` fallbacks) immediately, then streams a self-removing `<template>` swap chunk and resource data once pending resources settle |
| `escapeHtml(text, quoted?)` | `text` escaped for an element's content, or with `quoted` for an attribute value |

## JSX

Compiled for the server, each element becomes its HTML as strings, with holes for what is known only
when the code runs. Components compile as for the browser. Vite does this in a server build; with
esbuild or Bun, pass `generate: 'server'`, and to `bsc`, `--generate server`:

```js
// vite.config.js: `vite build --ssr src/server.tsx` compiles for the server
import brishstack from '@brishstack/compiler/vite';
export default { plugins: [brishstack()] };
```

```jsx
import { renderToString } from '@brishstack/web/server';
import { App } from './App.jsx';

const html = renderToString(() => <App />);
```

On the server, `innerHTML` is written as it is, `textContent` and a textarea's `value` as escaped
text, and the text of `<style>` and `<script>` unescaped, with an end tag in it broken up. A
`<select>`'s `value` is not written: mark the `<option>` with `selected`.

## Libraries with components

A library compiled for the browser cannot make HTML. So it brings a second set of files, and names them
`brishstack-server` in the `exports` of its package. `@brishstack/ui` does. The Vite plugin takes them for `ui` by
itself, and esbuild with `generate: 'server'`. Anywhere else, run `node --conditions=brishstack-server server.js`.

For another library, tell Vite to take it into the build, where that name is known:
`ssr: { noExternal: ['their-library'] }`. [Make such a library](compiler.md#a-library).

## What runs on the server

- **Memos, render effects, context, control flow, `Suspense`, `ErrorBoundary`, `lazy` and
  resources** run as in the browser.
- **`effect` and `onMount` do not run**: there is no page to act on yet.
- **Attributes are written as the browser helpers would**: `javascript:` URLs become `#` or `about:blank`, listeners
  (`onClick`, `on:name`), `ref`, `use:` and `prop:` are left out, `classList` and style objects become
  `class` and `style`, `true` writes a bare attribute and `false` or `null` none.
- **Text is escaped**; markup comes only from the literal text of templates.
- **`Portal` renders nothing**: its content belongs elsewhere on the page.
- **`Dynamic` renders its element or component**, and never a `<script>`. Its elements are marked for `hydrate`, as those
  of JSX are. For a page that no script takes over, `{ hydrate: false }` leaves the marks out.
- **A field given `prop:value` or `prop:checked` in a spread or by `Dynamic`** starts with that value in its attribute.
- Concurrent async renders do not share state.

## Hydration

`hydrate` takes over the HTML instead of building the page again: the server's elements stay, with
what a user typed or chose, the focus and the selection in a field, and the browser adds the listeners and
what changes.

```jsx
// server
import { renderToString } from '@brishstack/web/server';
import { App } from './App.jsx';

const html = renderToString(() => <App />);
const page = `<div id="app">${html}</div>`;
```

```jsx
// browser
import { hydrate } from '@brishstack/web/hydrate';
import { App } from './App.jsx';

hydrate(() => <App />, document.getElementById('app'));
```

The server marks each JSX template (`data-hk`) and the places the browser fills in (`<!--[-->`,
`data-ht`); `hydrate` removes the marks. The browser makes the text, lists and branches again, and
any element that does not match its template. An element that matches gets the attributes the
browser gives it and loses others, also those a script of yours has set by then, so the page always
ends as `render` would make it.

- Elements are moved back into place, so an `<iframe>` among them reloads.
- Templates are matched in the order they are made, which is the same on both sides. What only one
  side makes (`typeof window` in a view) can move the count: elements after it are made again, and
  what was typed in them is lost.
- What someone entered before the script ran counts more than what the app says: the field keeps it,
  and gets an `input` and a `change` event once the page is whole, so that the app hears of it. A form
  that sends itself on `change` does so then.
- After Back, browsers put old values into fields by themselves, some before the script and some after
  it. Give a field that shows what the address says, such as a filter, `autocomplete="off"`: then the
  address counts.
- A field is known by its `name`, or else its `id`. One with neither a `name` nor a fixed `id`
  (`createUniqueId`) can lose what was typed in it when content arrived late.
- Not kept: text of the page that is selected, and what was typed in a `contenteditable` element.
- An `ErrorBoundary` that shows its fallback can move the count as well.
- A `<details>` stays open if someone opened it.
- A resource with a `key` is sent with the page (see below). One without a key fetches again in the
  browser: after `renderToStringAsync` its `Suspense` shows the fallback until that request settles.
- `html` templates are hydrated when rendered with `{ hydrate: true }` (e.g. `renderToString(() => App(), { hydrate: true })`). Without `{ hydrate: true }`, they are made again in the browser while any JSX inside them is taken over.

## Resource data

Give a resource a `key` and the server sends its value with the page, as JSON in a
`<script type="application/json">` at the end of the HTML. While the browser hydrates, a resource
with that key starts from the value instead of fetching, so its content is taken over as it is.

```jsx
import { resource, Suspense } from '@brishstack/js/async';

function Profile(props) {
  const [user] = resource(() => fetchUser(props.id), { key: `user:${props.id}` });
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <h1>{user()?.name}</h1>
    </Suspense>
  );
}
```

- A key names one value: resources with different data need different keys.
- The value must survive JSON: a `Date` arrives as a string, a `Map` as `{}`.
- Only while `hydrate` runs: a resource made later (a lazy component, a page the user opens) fetches.
- A failed request is not sent: the browser fetches it again.
- The values are visible in the page source, like the HTML: do not key anything private to the server.

## Streaming

`renderToStream` returns a Web `ReadableStream<string>` compatible with Node.js 22+, Bun, Deno, and
edge runtimes:

```jsx
import { renderToStream } from '@brishstack/web/server';
import { App } from './App.jsx';

export function answer() {
  const stream = renderToStream(() => <App />, { timeout: 10_000 });
  return new Response(stream, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
```

When there are no pending async resources, the stream emits the exact same single chunk as
`renderToString`. When resources are pending, the initial shell flushes immediately between marker
comments (`<!--bs:s:N-->...<!--bs:e:N-->`), and once resources settle, a self-removing `<template>`
and inline `<script>` swap the resolved markup in place and append `<script data-bs-data>` for
`hydrate()`.
