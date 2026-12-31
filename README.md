# BrishStack reactive library

A fine-grained reactive UI library for the BrishStack frontend stack, as five packages:

| Package | What it is | Needs |
|---|---|---|
| [`@brishstack/signals`](packages/signals) | The engine: signals, memos, effects, ownership. No UI. | nothing |
| [`@brishstack/js`](packages/core) | Components and control flow for any renderer. Re-exports the engine. | `signals` |
| [`@brishstack/store`](packages/store) | State management with nested reactive stores. | `signals` |
| [`@brishstack/web`](packages/web) | The DOM renderer, `html` templates and JSX element types. | `js`, `signals` |
| [`@brishstack/compiler`](packages/compiler) | Compiles JSX, at build time. | a build tool |

## Status

Milestones 1 (the reactive core and the store), 2 (the DOM layer), 3 (the compiler) and 4 (async) are done. The first release is `0.1.0`: until `1.0.0`, a minor release may change the API ([VERSIONING.md](VERSIONING.md)).
In development, add the `development` export condition for warnings about common mistakes (Vite does
that in its dev server); without it, builds hold none.
Server rendering of `html` templates and JSX (`renderToString`, `renderToStringAsync`, `renderToStream`), hydration of JSX and `html` templates, and resource serialization are available ([guide](docs/server.md)).

On the reactive-core micro-benchmarks in [`bench/compare.mjs`](bench/compare.mjs), the engine is about four times faster than solid-js 2.0.5 (geometric mean 0.23, Node 26, Apple M1; see [BENCHMARKS.md](BENCHMARKS.md)).
These are micro-benchmarks of signals, memos and effects, not a measure of page-level performance.
In [`bench/dom`](bench/dom), `html` templates take about the same time as SolidJS 2's compiled output or less (ratios of 0.92 to 0.94 on average and at most 1.10 in any scenario, over two runs).
It times create, update, select, swap, remove and clear on the rows of a table (not replace-all or append), with layout included in the timing, in headless Chromium on an Apple M1.
Beside React, Preact, Vue, Svelte, Solid and Angular, the same small table app has the smallest script (7.0 kB gzip) and updates about as fast as Solid's, which is a little ahead ([seven libraries](BENCHMARKS.md#seven-libraries)).
See [the engine decision](docs/decisions/reactive-core-algorithm.md) for the method and numbers.

## Reactive core

Everything here is exported by `@brishstack/signals`, and again by `@brishstack/js`, apart from `children`, `mergeProps` and `splitProps`, which only `@brishstack/js` has. To use `<Ctx.Provider>` in JSX, take `createContext` from `@brishstack/js`: the engine's own does not type its `Provider` as renderable.

| Export | What it does |
|---|---|
| `signal` | A reactive value, returned as `[read, write]`. |
| `memo` | A cached derived value, computed lazily when read. |
| `effect` | Run a function now or after the current root or batch, and again when what it read changes. Returns a dispose function. |
| `renderEffect` | An effect that runs immediately and, on updates, before `effect`s. Returns a dispose function. |
| `batch` | Group writes so that effects run once, after the group. |
| `untrack` | Read without subscribing. |
| `createRoot` | Start an ownership scope with its own dispose function. A root created inside another scope is also disposed with that scope. |
| `getOwner` | The current ownership scope. |
| `runWithOwner` | Run a function inside a saved scope. |
| `onCleanup` | Run a function before the current computation re-runs, or when its scope is disposed. |
| `onMount` | Run a function once, after the current root or batch. A function it returns is a cleanup, run when the scope is disposed. |
| `catchError` | Handle errors thrown in a scope and in what it creates. |
| `createContext` | A value that is passed down the ownership tree. |
| `useContext` | Read the nearest provided value of a context. |
| `on` | Wrap a function for `memo` or `effect` so that only the listed dependencies are tracked. |
| `watch` | Call back when a source changes. Returns a dispose function. |
| `createSelector` | An "is this key selected?" test that only re-runs the readers of the old and the new key. |
| `createUniqueId` | A deterministic id, counted per root. |
| `mapArray` | Map a list to rows, one per item, reusing rows by identity or by key. |
| `indexArray` | Map a list to rows, one per position. |
| `children` | Resolve nested accessors and arrays of children. |
| `mergeProps` | Merge props objects without reading them early. |
| `splitProps` | Split a props object by key without reading it early. |

The types `Accessor`, `Setter`, `Signal`, `SignalOptions`, `Owner`, `Context`, `DepValues` (the values of an array of accessors, as `on` and `watch` pass them), `MergeProps` and `SplitResult` are exported too.

### Signals, memos and effects

```ts
import { batch, effect, memo, signal, untrack } from '@brishstack/js';

const [count, setCount] = signal(1);
const [step] = signal(10);
const double = memo(() => count() * 2);

const dispose = effect(() => {
  console.log(`double ${double()}, step ${untrack(step)}`);
}); // logs "double 2, step 10"

setCount(2); // logs "double 4, step 10"
setCount((n) => n + 1); // logs "double 6, step 10"

batch(() => {
  setCount(4);
  setCount(5);
}); // logs "double 10, step 10"

dispose();
setCount(6); // the effect is gone
console.log(double()); // logs "12"
```

`signal` and `memo` take `{ equals }`: a comparison function (default `Object.is`), or `false` to notify on every write.

```ts
import { effect, renderEffect, signal } from '@brishstack/js';

const [items, setItems] = signal(['a'], { equals: false });

effect(() => console.log('effect', items().length)); // logs "effect 1"
renderEffect(() => console.log('render', items().length)); // logs "render 1"

setItems((list) => {
  list.push('b');
  return list;
}); // logs "render 2" logs "effect 2"
```

### Ownership, cleanup, errors and context

Effects and memos created inside a root or another computation belong to it and are disposed with it.
`effect` ignores what its function returns: register teardown with `onCleanup`.

```ts
import { createRoot, effect, getOwner, onCleanup, onMount, runWithOwner, signal } from '@brishstack/js';
import type { Owner } from '@brishstack/js';

const [room, setRoom] = signal('a');
let owner: Owner | null = null;

const dispose = createRoot((dispose) => {
  owner = getOwner();
  onMount(() => console.log('mounted')); // runs when the root's function has returned
  effect(() => {
    const name = room();
    console.log('join', name);
    onCleanup(() => console.log('leave', name));
  });
  console.log('setup done'); // logs "setup done"
  return dispose;
}); // logs "mounted" logs "join a"

setRoom('b'); // logs "leave a" logs "join b"

runWithOwner(owner, () => onCleanup(() => console.log('root disposed')));
dispose(); // logs "leave b" logs "root disposed"
```

```ts
import { catchError, createContext, effect, signal, useContext } from '@brishstack/js';

const [value, setValue] = signal(1);

catchError(
  () => {
    effect(() => {
      if (value() > 1) throw new Error('too big');
      console.log('value', value());
    }); // logs "value 1"
  },
  (err) => console.log('caught', (err as Error).message),
);
setValue(2); // logs "caught too big"

const Theme = createContext('light');

Theme.Provider({
  value: 'dark',
  get children() {
    console.log(useContext(Theme)); // logs "dark"
    return null;
  },
});
console.log(useContext(Theme)); // logs "light"
```

Without the compiler, `children` of a `Provider` must be a getter, as above, so that it is evaluated inside the provider.

### Watching, selecting and ids

```ts
import { createRoot, createSelector, createUniqueId, effect, on, signal, watch } from '@brishstack/js';

const [a, setA] = signal(1);
const [b, setB] = signal(2);

effect(on(a, (value) => console.log('a', value, 'b', b()))); // logs "a 1 b 2"
setB(3); // b is not a dependency
setA(4); // logs "a 4 b 3"

const stop = watch(a, (next, prev) => console.log(`a went from ${prev} to ${next}`));
setA(5); // logs "a 5 b 3" logs "a went from 4 to 5"
stop();

const [selected, setSelected] = signal(1);
createRoot(() => {
  const isSelected = createSelector(selected);
  for (const id of [1, 2, 3]) {
    effect(() => console.log(id, isSelected(id)));
  }
}); // logs "1 true" logs "2 false" logs "3 false"
setSelected(2); // logs "1 false" logs "2 true"

const ids = () => createRoot(() => [createUniqueId(), createUniqueId()], { prefix: 'form-' });
console.log(ids().join(' ')); // logs "form-0 form-1"
console.log(ids().join(' ')); // logs "form-0 form-1"
```

`on(deps, fn)` calls `fn(input, prevInput, prev)`: the current value of `deps`, its value at the previous run (`undefined` the first time), and what `fn` itself returned the previous time (`undefined` the first time).
It also takes an array of accessors (then `input` is an array of their values, typed as a tuple), and `{ defer: true }` to skip the first run.
`watch` skips the first run unless given `{ immediate: true }`, and also takes an array of accessors.

```ts
import { memo, on, signal } from '@brishstack/js';

const [n, setN] = signal(1);
const total = memo(on(n, (value, prevValue, prevTotal: number | undefined) => (prevTotal ?? 0) + value));
console.log(total()); // logs "1"
setN(2);
console.log(total()); // logs "3"
```

`createSelector(source, equals)` takes an optional `equals(key, value)` that decides whether `key` counts as selected for the source's current `value` (default `key === value`).
With a custom `equals`, every key in use is re-checked on each change.

### Lists

```ts
import { createRoot, effect, indexArray, mapArray, onCleanup, signal } from '@brishstack/js';

const [users, setUsers] = signal([{ id: 1, name: 'Ada' }]);

createRoot(() => {
  const rows = mapArray(
    users,
    (user, index) => {
      onCleanup(() => console.log('removed', user.name));
      return () => `${index()}:${user.name}`;
    },
    { key: (user) => user.id },
  );
  effect(() => console.log(rows().map((row) => row()).join(' ')));
}); // logs "0:Ada"

setUsers([{ id: 2, name: 'Bo' }, { id: 1, name: 'Ada' }]); // logs "0:Bo 1:Ada"
setUsers([{ id: 2, name: 'Bo' }, { id: 1, name: 'Grace' }]); // the key matches: the row keeps its original item
setUsers([{ id: 1, name: 'Grace' }]); // logs "removed Bo" logs "0:Ada"

const [letters, setLetters] = signal(['x', 'y']);

createRoot(() => {
  const rows = indexArray(letters, (letter, position) => () => `${position}=${letter()}`);
  effect(() => console.log(rows().map((row) => row()).join(' ')));
}); // logs "0=x 1=y"

setLetters(['y', 'x', 'z']); // logs "0=y 1=x 2=z"
```

Both take a `fallback` option for an empty list.

### Props and children

```ts
import { children, createRoot, mergeProps, signal, splitProps } from '@brishstack/js';

const [label, setLabel] = signal('Save');
const props = {
  get label() {
    return label();
  },
  color: undefined,
  id: 'save',
};

const merged = mergeProps({ color: 'blue', size: 'm' }, props);
console.log(merged.label, merged.color, merged.size); // logs "Save blue m"

const [local, rest] = splitProps(merged, ['label', 'color']);
setLabel('Saved');
console.log(local.label, local.color); // logs "Saved blue"
console.log(Object.keys(rest).join(' ')); // logs "size id"

createRoot(() => {
  const resolved = children(() => [() => label(), [false, null, 'now']]);
  console.log(resolved.toArray().join(' ')); // logs "Saved now"
});
```

## Rendering

`Show`, `Switch`, `Match`, `For` and `Index` come from `@brishstack/js`; `render`, `Dynamic`, `Portal` and the low-level helpers from `@brishstack/web`; `html`, `svg`, `mathml` and `live` from `@brishstack/web/html`. The [DOM guide](docs/dom.md) covers them, the rules for `html` templates, events and safety.

```js
import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';

const [count, setCount] = signal(0);
render(() => html`<button onClick=${() => setCount(count() + 1)}>Clicked ${count} times</button>`, document.body);
```

A `Renderable` is a node (once the project imports `@brishstack/web`), a string or number (always rendered as text), `null`, `undefined` or a boolean (nothing), an array of these, or a function returning one of these, which stays live.

`@brishstack/js/jsx-runtime` and `/jsx-dev-runtime` hold the `JSX` namespace; importing `@brishstack/web` anywhere in a project adds the HTML, SVG and MathML elements to it. JSX has to be compiled by [`@brishstack/compiler`](docs/compiler.md); their `jsx()` functions throw if it was not. TypeScript needs both options to find the types (`@brishstack/tsconfig` sets them):

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "@brishstack/js" } }
```

A JSX expression is typed as `Renderable`, so naming the element takes a cast: `const el = <div /> as HTMLDivElement`. Attributes take values, not accessors. Declare a custom element by augmenting `JSX.IntrinsicElements`.

## Store

Everything here is exported by `@brishstack/store`.

| Export | What it does |
|---|---|
| `store` | A reactive nested object or array, returned as `[state, setState]`. Reads are tracked per property. |
| `produce` | Update a store by mutating a draft. |
| `reconcile` | Diff new data into a store, keeping the objects that match. |
| `unwrap` | The raw data behind a store. |

The types `SetStoreFunction`, `StoreAt`, `StoreKey`, `StorePatch`, `StorePathPart`, `StoreValue` and `ReconcileOptions` are exported too.

### Reading and setting

`state` is read-only. `setState` takes a patch to merge, a function returning a patch, or a path followed by a value or updater.
A path part is a key, an array of keys, or (on arrays) a filter function.

```ts
import { effect } from '@brishstack/js';
import { store } from '@brishstack/store';

const [state, setState] = store({
  title: 'Todos',
  draft: 'x',
  todos: [{ text: 'write', done: false }],
});

effect(() => console.log(state.title)); // logs "Todos"
effect(() => console.log(state.todos.filter((todo) => todo.done).length, 'done')); // logs "0 done"

setState({ title: 'Tasks' }); // logs "Tasks"
setState((prev) => ({ title: `My ${prev.title}` })); // logs "My Tasks"
setState('todos', 0, 'done', true); // logs "1 done"
setState('todos', (todos) => [...todos, { text: 'ship', done: false }]); // logs "1 done"
setState('todos', (todo) => !todo.done, 'done', true); // logs "2 done"

setState({ draft: undefined });
console.log('draft' in state); // logs "false"
```

### `produce`, `reconcile` and `unwrap`

```ts
import { effect } from '@brishstack/js';
import { produce, reconcile, store, unwrap } from '@brishstack/store';

const [state, setState] = store({ todos: [{ id: 1, text: 'write', done: false }] });

effect(() => console.log(state.todos.map((todo) => todo.text).join(', '))); // logs "write"

setState(
  produce((draft) => {
    draft.todos[0].done = true;
    draft.todos.push({ id: 2, text: 'ship', done: false });
  }),
); // logs "write, ship"

const first = state.todos[0];
setState(
  'todos',
  reconcile([
    { id: 2, text: 'ship it', done: false },
    { id: 1, text: 'write', done: true },
  ]),
); // logs "ship it, write"
console.log(state.todos[1] === first); // logs "true"

console.log(JSON.stringify(unwrap(state).todos[1])); // logs "{"id":1,"text":"write","done":true}"
```

`reconcile` matches array items by `id` unless you pass `{ key }`, and removes keys that the new data lacks unless you pass `{ merge: true }`.
Only string keys are reconciled: symbol keys of the new data are not copied, and symbol keys already in the state are left alone.

### Optional entries

| Entry | What it adds |
|---|---|
| `@brishstack/store/define` | `defineStore` (actions, derived values, `reset`, middleware), `asyncAction`, `createStoreScope` |
| `@brishstack/store/persist` | `persist` and `persisted`: save and restore a store |
| `@brishstack/store/devtools` | `devtools`: a log of actions with time travel |

See [the store guide](docs/store.md).

## Behaviour worth knowing

- **A function passed to a setter is an updater.** To store a function in a signal, write `set(() => fn)`. The same holds for the last argument of a store path.
- **`setState(fn)` is not a mutator.** `fn` returns a partial object to merge. To mutate, use `setState(produce(fn))`.
- **`undefined` deletes a store key**, in patches, path writes and drafts.
- **`undefined` does not override in `mergeProps`**: the earlier source's value shows through.
- **`mergeProps` and `splitProps` see own enumerable properties only.** Inherited properties (from a prototype) are neither merged nor split: an inherited key you ask `splitProps` for is in neither the picked object nor the rest.
- **A memo may write a signal it read** (to normalise a value, or fill a cache). It then runs again until a run leaves its inputs unchanged; after 100 runs in a row it throws an error saying the memo keeps invalidating itself.
- **Scopes that are already disposed stay dead.** An effect, memo or root created under a disposed owner (for example with `runWithOwner` after the component is gone) is created disposed: an effect never runs, a memo is computed once when first read and never updates, and a root still runs its function but nothing created in it stays live.
- **`onCleanup` under a disposed owner runs at once**, like a cleanup returned by `onMount` after its scope is gone. If it throws, the error goes to that owner's `catchError` handler, or is thrown when there is none.
- **A `catchError` scope handles its own cleanup errors**, also when an outer scope disposes it. What its handler rethrows goes to the next handler out.
- **Effect timing.** At the top level, `effect` runs immediately. Inside `createRoot`, `batch` or another effect it is queued and runs afterwards. `renderEffect` runs immediately.
- **A keyed `mapArray` row keeps the item it was created with**, even when a new object with the same key arrives. Use a store with `reconcile`, or `indexArray`, to see new data.
- **`createUniqueId` is deterministic per root**: two roots with the same prefix produce the same ids. Give each a different `prefix` if the ids share a page.
- **The store writes into your object.** `store(data)` wraps `data` itself, without copying. Only plain objects and arrays are tracked; class instances, `Map`, `Set` and frozen values are not.
- **Load one copy.** Signals from one copy of `@brishstack/signals` are not tracked by another; a second copy logs a warning.

## Development

Requires Node 22 or later.

```sh
npm ci
npm test            # unit tests (Node, and the DOM renderer under happy-dom)
npm run test:browser  # DOM tests in Chromium, Firefox and WebKit (once: npx playwright install chromium firefox webkit)
npm run typecheck   # set TSC=/path/to/tsc to check with another TypeScript
npm run build       # compile every package to its dist/
npm run check:packed  # install the packed packages and check them (build first)
npm run bench       # speed gate against solid-js (build first)
npm run bench:dom   # DOM speed gate against SolidJS in Chromium (build first)
npm run size        # min+gzip size gate: core+DOM <= 10 KB; store and html <= 3 KB each on top (build first)
npm run coverage    # tests with coverage thresholds
npm run check       # Biome lint and format check (npm run format writes)
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the gates, tests-first and sign-off rules.

## Project

- [Architecture](ARCHITECTURE.md): how the packages fit together, and why
- [Roadmap](ROADMAP.md): where we are, what is next, and what we will not do
- [Versioning and stability](VERSIONING.md): what a version number promises, and the public API
- [Compatibility](COMPATIBILITY.md): browsers, runtimes, TypeScript and build tools, and how each is checked
- [Benchmarks](BENCHMARKS.md): what we claim, what we do not, and how to reproduce it
- [Governance](GOVERNANCE.md): who decides, and how
- [Security](SECURITY.md): how to report a vulnerability, and what is in scope

## Documentation

- [Elements and attributes](docs/dom.md): templates, events, components and safety
- [Examples](examples/): five small apps (each in `html` templates and JSX) plus a server-rendered JSX blog example
- [The compiler guide](docs/compiler.md)
- [Async, Suspense and error boundaries](docs/async.md)
- [Server rendering & streaming](docs/server.md)
- [Releasing](docs/releasing.md)
- [Reactive core algorithm decision](docs/decisions/reactive-core-algorithm.md)
- [The reactive engine](docs/engine.md): modules, algorithm and invariants, for contributors

## Licence

[MIT](LICENSE)
