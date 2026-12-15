# Server rendering

`@brishstack/web/server` renders the same components and `html` templates to an HTML string, on a
server or anywhere without a DOM (Node.js 22+, Bun, Deno).

```js
import { renderToString, renderToStringAsync } from '@brishstack/web/server';

const page = renderToString(() => App());           // what is ready now
const full = await renderToStringAsync(() => App()); // after every resource has settled
```

| Function | Returns |
|---|---|
| `renderToString(fn)` | The HTML now. A `Suspense` still waiting shows its fallback |
| `renderToStringAsync(fn, { timeout })` | The HTML once every resource `fn` started has settled, lazy components and resources they start included. After `timeout` ms (default 10 000) it renders what is there |
| `escapeHtml(text, quoted?)` | `text` escaped for an element's content, or with `quoted` for an attribute value |

## JSX

Compiled for the server, each element becomes its HTML as strings, with holes for what is known only
when the code runs. Components compile as for the browser. Vite does this in a server build; with
esbuild, Bun or `bsc`, pass `generate: 'server'`:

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

## What runs on the server

- **Memos, render effects, context, control flow, `Suspense`, `ErrorBoundary`, `lazy` and
  resources** run as in the browser.
- **`effect` and `onMount` do not run**: there is no page to act on yet.
- **Attributes are written as the browser helpers would**: `javascript:` URLs become `#`, listeners
  (`onClick`, `on:name`), `ref`, `use:` and `prop:` are left out, `classList` and style objects become
  `class` and `style`, `true` writes a bare attribute and `false` or `null` none.
- **Text is escaped**; markup comes only from the literal text of templates.
- **`Portal` renders nothing**: its content belongs elsewhere on the page.
- **`Dynamic` renders its element or component**, and never a `<script>`.
- Concurrent async renders do not share state.

## Hydration

`hydrate` takes over the HTML instead of building the page again: the server's elements stay, with
what a user typed and the focus, and the browser adds the listeners and what changes.

```jsx
// server
const html = renderToString(() => <App />);
// page: <div id="app">${html}</div>

// browser
import { hydrate } from '@brishstack/web/hydrate';
hydrate(() => <App />, document.getElementById('app'));
```

The server marks each JSX template (`data-hk`) and the places the browser fills in (`<!--[-->`,
`data-ht`); `hydrate` removes the marks. The browser makes the text, lists and branches again, and
any element that does not match its template, so the page always ends as `render` would make it.

- Elements are moved back into place, so an `<iframe>` among them reloads.
- Templates are matched in page order. JSX made before the element it goes into (held in a
  variable first) is made again in the browser, as is the element around it.
- A resource with a `key` is sent with the page (see below). One without a key fetches again in the
  browser: after `renderToStringAsync` its `Suspense` shows the fallback until that request settles.
- `html` templates are made again in the browser; the JSX inside them is taken over.

## Resource data

Give a resource a `key` and the server sends its value with the page, as JSON in a
`<script type="application/json">` at the end of the HTML. While the browser hydrates, a resource
with that key starts from the value instead of fetching, so its content is taken over as it is.

```jsx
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

## Not yet

- Hydration of `html` templates.
- Streaming.
