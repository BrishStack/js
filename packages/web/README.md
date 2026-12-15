# @brishstack/web

The DOM renderer: render, html templates and JSX element types. Needs `@brishstack/js` and `@brishstack/signals` installed beside it.

```ts
import { signal } from '@brishstack/signals';
import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';

const [count, setCount] = signal(0);
render(() => html`<button onclick=${() => setCount((n) => n + 1)}>${count}</button>`, document.body);
```

See the [repository README](https://github.com/BrishStack/js#readme).
