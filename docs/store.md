# The store

`@brishstack/store` keeps nested state whose readers update property by property. `store`, `produce`,
`reconcile` and `unwrap` are described in the [README](../README.md#store). This guide covers the
optional entries; an app pays only for the ones it imports.

## Saving state: `@brishstack/store/persist`

```js
import { store } from '@brishstack/store';
import { persist } from '@brishstack/store/persist';

const [state, setState] = store({ todos: [], filter: 'All' });
const saved = persist(state, setState, { key: 'todos', storage: () => localStorage });
```

The saved state is merged in before `persist` returns, so the first render already shows it. After
that, every change is saved.

| Option | Meaning |
|---|---|
| `key` | The storage key |
| `storage` | Anything with `getItem` and `setItem`, or a function returning it. Use the function form for `localStorage`, which throws on access when site data is blocked |
| `version`, `migrate` | The version of the saved shape; `migrate(data, version)` turns older data into the current one. Without it, data of another version is ignored |
| `validate` | Return `false` to ignore data of the wrong shape |
| `onError` | Told of every failure, with `'load'`, `'save'` or `'clear'`. Default: a console warning |

A failure never stops the app. Data that cannot be used stays in storage untouched until the next
change overwrites it. `saved.stop()` stops saving; `saved.clear()` removes the saved state.

The state must survive `JSON.stringify`. Asynchronous storage, such as IndexedDB, is not supported.
