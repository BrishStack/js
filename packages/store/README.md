# @brishstack/store

Nested reactive stores for state management. Needs `@brishstack/signals` installed beside it.

```ts
import { store } from '@brishstack/store';

const [state, setState] = store({ todos: [] as string[] });
setState('todos', (todos) => [...todos, 'write docs']);
```

Optional entries: `/define` (actions), `/persist` (saving) and `/devtools`; see
[the store guide](https://github.com/BrishStack/js/blob/main/docs/store.md).

See the [repository README](https://github.com/BrishStack/js#readme).
