# @brishstack/js

Components and control flow for any renderer. Needs `@brishstack/signals` installed beside it.

```ts
import { signal, memo } from '@brishstack/js';

const [count] = signal(2);
const double = memo(() => count() * 2);
```

`@brishstack/js/async` adds resources, `Suspense`, `ErrorBoundary` and `lazy`: see
[the guide](../../docs/async.md).

Not published yet. See the [repository README](../../README.md).
