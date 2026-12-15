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

- JSX on the server: the compiler's server output is the next step.
- Hydration: the browser still renders the page itself. Render on the server for the first paint
  and for search engines, then render again in the browser.
- Streaming.
