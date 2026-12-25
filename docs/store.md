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
that, every change is saved. Objects are merged key by key, so a field your app added since the save
keeps its initial value; a list is taken as saved. Saved data that is a list where the state is an
object, or the other way round, is refused.

| Option | Meaning |
|---|---|
| `key` | The storage key |
| `storage` | Anything with `getItem` and `setItem`, or a function returning it. Use the function form for `localStorage`, which throws on access when site data is blocked |
| `version`, `migrate` | The version of the saved shape; `migrate(data, version)` turns older data into the current one. Without it, data of another version is ignored |
| `validate` | Return `false` to ignore data of the wrong shape |
| `onError` | Told of every failure, with `'load'`, `'save'` or `'clear'`. Default: a console warning |

`clear()` needs a storage with `removeItem`.

A failure never stops the app. Data that cannot be used stays in storage untouched until the next
change overwrites it. `saved.stop()` stops saving; `saved.clear()` removes the saved state.

The state must survive `JSON.stringify`. Asynchronous storage, such as IndexedDB, is not supported.

## Actions: `@brishstack/store/define`

```js
import { defineStore } from '@brishstack/store/define';

export const todos = defineStore(
  { todos: [] },
  (set, state) => ({
    add: (text) => set('todos', (list) => [...list, { id: list.length + 1, text, done: false }]),
  }),
  { derived: (state) => ({ left: () => state.todos.filter((todo) => !todo.done).length }) },
);

todos.add('Write docs');
todos.state.todos; // read
todos.left(); // a derived value is an accessor
```

`set` is the store's setter and stays inside: outside code can read `state` but changes it only
through an action. An action notifies once however many writes it makes (writes after an `await` notify
one by one), and calling one inside an
effect does not make the effect depend on what the action reads. No root is needed around
`defineStore`; defined inside a component, it is disposed with it. The object you pass as the initial
state is copied, not changed; only plain objects and arrays are copied, so a `Map`, `Set` or class
instance in it is shared, and `reset` does not restore what was changed inside it.

`todos.reset()` returns to the initial state, changing only what differs.

### Middleware

Middleware runs around every action, `reset` included, the first one outermost:

```js
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';

const logger = {
  action(call, next) {
    console.log(call.name, call.args);
    return next();
  },
};

defineStore({ todos: [] }, actions, { middleware: [logger, persisted({ key: 'todos', storage: () => localStorage })] });
```

`call` has `name`, `args`, `state` and `set`. Return what `next()` returns, or do not call it to stop
the action; do not stop an asynchronous action, whose caller expects a promise. `init({ state, set })`
runs once, when the store is defined. `persisted` (from `@brishstack/store/persist`) takes the options
of `persist`; keep what it returns to call `stop()` or `clear()`, for example when signing out.

## Devtools: `@brishstack/store/devtools`

```js
import { defineStore } from '@brishstack/store/define';
import { devtools } from '@brishstack/store/devtools';

const tools = devtools({ limit: 100 });
const todos = defineStore({ todos: [] }, actions, { middleware: [tools] });

tools.history(); // [{ name: '@init', … }, { name: 'add', args, state, at }]
tools.jump(0); // back to the oldest entry kept: the starting state, until `limit` drops it
```

Each entry is a copy of the whole state, so use it while developing. An asynchronous action is logged
when it starts and again when it settles. One `devtools()` serves one store. This is a log your own
code can read and render, not a browser extension.

## A store per server request

A store defined at module level is shared by everything that imports it. On a server that means every
visitor, so make one per request:

```ts
import { createStoreScope, defineStore } from '@brishstack/store/define';

const session = createStoreScope((user: string) => defineStore({ user }, actions));

session.provide((store, dispose) => {
  const page = renderPage(); // anything in here can call session.use()
  dispose();
  return page;
}, request.user);
```

`use()` follows the owner of what is being set up: call it at the top of a component, not in an event
handler or after an `await`. How to render on a server: [server rendering](server.md).

## Asynchronous actions

```js
import { asyncAction, defineStore } from '@brishstack/store/define';

const users = defineStore({ list: [] }, (set) => ({
  load: asyncAction(async () => set('list', await fetchUsers())),
}));

users.load();
users.load.pending(); // true while any call runs
users.load.error(); // why the latest call failed
```

The call returns a promise that still rejects on failure; `error()` keeps the reason for the screen.
When calls overlap, their writes happen in the order they finish: cancel or ignore stale requests in
the function if that matters. An action does not make a `Suspense` wait. For data that a page needs
before it can show, use a [`resource`](async.md#resource).
