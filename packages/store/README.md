# @brishstack/store

Nested reactive stores for state management. Needs `@brishstack/signals` installed beside it.

```ts
import { store } from '@brishstack/store';

const [state, setState] = store({ todos: [] as string[] });
setState('todos', (todos) => [...todos, 'write docs']);
```

Optional entries: `/define` (actions), `/persist` (saving) and `/devtools`; see
[the store guide](../../docs/store.md).

Not published yet. See the [repository README](../../README.md).
