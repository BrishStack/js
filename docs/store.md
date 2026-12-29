# The store

A signal holds one value. A store holds many, with levels: a list of teas, each with a name and a number of bags. Change one of them, and only the places that show this one are updated. It is a package of its own:

```sh
npm install @brishstack/store
```

```tsx live height=250
import { For } from '@brishstack/js';
import { store } from '@brishstack/store';

export default () => {
  const [state, setState] = store({
    teas: [
      { name: 'Assam', bags: 2 },
      { name: 'Sencha', bags: 1 },
    ],
  });
  const total = () => state.teas.reduce((sum, tea) => sum + tea.bags, 0);

  return (
    <div class="grid gap-3">
      <For each={state.teas}>
        {(tea, at) => (
          <button class="btn" onClick={() => setState('teas', at(), 'bags', (bags) => bags + 1)}>
            {tea.name}: {tea.bags}
          </button>
        )}
      </For>
      <p>Together: {total()} bags</p>
    </div>
  );
};
```

Two things are not as with a signal:

- **You read it without calling it:** `state.teas[0].bags`. Like a signal, it is live where you read it: in JSX, a `memo` or an effect.
- **You change it only with `setState`.** `state.teas[0].bags = 3` throws an error.

A single number, text or switch needs no store. Take a signal.

## Changing it

Say the way to the value, then the new value, or a function that makes it from the old one:

```ts
import { store } from '@brishstack/store';

const [state, setState] = store({
  shop: { name: 'Leaf', open: false },
  teas: [
    { id: 1, name: 'Assam', bags: 2 },
    { id: 2, name: 'Sencha', bags: 0 },
  ],
});

setState('shop', 'open', true); // one value
setState('shop', { name: 'Leaf & Co', open: true }); // a whole object, in place of the old one
setState('teas', 0, 'bags', (bags) => bags + 1); // from the old value
setState('teas', (tea) => tea.bags === 0, 'bags', 10); // all that match
setState('teas', (teas) => [...teas, { id: 3, name: 'Oolong', bags: 5 }]); // add
setState('teas', (teas) => teas.filter((tea) => tea.id !== 1)); // take out
```

An object at the end of the way replaces the old one, so give all of its keys, or go one step further to change one. Only at the top are the keys you leave out kept: `setState({ shop: … })` does not touch `teas`.

### Many changes at once

With `produce` you change a draft as you would a plain object:

```ts
import { produce, store } from '@brishstack/store';

const [state, setState] = store({ teas: [{ name: 'Assam', bags: 2 }] });

setState(
  produce((draft) => {
    draft.teas[0]!.bags = 5;
    draft.teas.push({ name: 'Sencha', bags: 1 });
  }),
);
```

### New data from a server

A server sends all of it again, also what is the same. `reconcile` finds what is different by `id`, and changes only that. The rows on the page stay:

```ts
import { reconcile, store } from '@brishstack/store';

interface Tea {
  id: number;
  name: string;
}

const [state, setState] = store({ teas: [] as Tea[] });

export async function load() {
  const teas: Tea[] = await (await fetch('/teas')).json();
  setState('teas', reconcile(teas));
}
```

Every form of these is in [every store function](https://js.brishstack.com/docs/reference-store).

The rest of this page is about four more entries: saving, actions, devtools and stores on a server. An app pays only for those that it imports.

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
