# @brishstack/store

Nested reactive stores for state management. Needs `@brishstack/signals` installed beside it.

```ts
import { store } from '@brishstack/store';

const [state, setState] = store({ todos: [] as string[] });
setState('todos', (todos) => [...todos, 'write docs']);
```

Not published yet. See the [repository README](../../README.md).
