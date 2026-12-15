# @brishstack/js

Components and control flow for any renderer. Needs `@brishstack/signals` installed beside it.

```ts
import { signal, memo } from '@brishstack/js';

const [count] = signal(2);
const double = memo(() => count() * 2);
```

`@brishstack/js/async` adds resources, `Suspense`, `ErrorBoundary` and `lazy`: see
[the guide](https://github.com/BrishStack/js/blob/main/docs/async.md).

See the [repository README](https://github.com/BrishStack/js#readme).
