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

## Not yet

- Hydration: the browser still renders the page itself. Render on the server for the first paint
  and for search engines, then render again in the browser.
- Streaming.
