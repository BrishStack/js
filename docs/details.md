# Details worth knowing

Small rules that surprise people, all in one place. The functions themselves are in the [reference](https://js.brishstack.com/docs/reference).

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

## JSX and TypeScript

- **A JSX expression has the type `Renderable`.** To use it as an element, say which: `const el = (<div />) as HTMLDivElement`.
- **Attributes take values, not accessors:** `title={name()}`, not `title={name}`.
- **A custom element** gets its types when you add it to `JSX.IntrinsicElements`.
- **Without the compiler**, `children` of a `Provider` must be a getter (`get children() { … }`), so that it is read inside the provider.

## Warnings while you develop

The packages warn about common mistakes in a build with the export condition `development`. Vite sets it in its dev server. Finished builds hold none of these warnings.
