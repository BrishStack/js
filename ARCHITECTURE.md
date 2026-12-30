# Architecture

How the packages fit together and why they are built this way. For the internals of one part, follow the links to its own document.

## The idea in one paragraph

A UI is a function from state to the DOM. Most libraries rebuild a description of the whole result when state changes and then work out what differs. BrishStack does the opposite: state lives in **signals**, a template is cloned once, and each signal is wired to exactly the text node, attribute or list that reads it. When a signal changes, only those places run. Nothing is compared, and a component function runs once, not on every update.

## The packages

```
@brishstack/signals   the engine: signals, memos, effects, ownership. No UI.
        ▲       ▲
        │       └──────────────┐
@brishstack/js          @brishstack/store
components, control flow  nested reactive state
        ▲
@brishstack/web        the DOM renderer, `html` templates, server rendering, hydration

@brishstack/compiler   a build tool: JSX to code that calls @brishstack/web. Imports none of the above.
```

An arrow means "depends on". Dependencies point one way, and `tests/layering.test.ts` fails the build on an import that goes against it.

| Package | Owns | Does not own |
| --- | --- | --- |
| `signals` | The reactive graph and the ownership tree | Anything about a UI or a DOM |
| `js` | Components, `Show`, `For`, `Suspense`-style async, context | Any DOM code, so another renderer can sit beside `web` |
| `store` | Deeply reactive objects, `produce`, `reconcile`, `persist` | Components or a renderer |
| `web` | Creating, updating and removing DOM; `html` templates; JSX element types; server rendering; hydration | The reactive engine |
| `compiler` | Turning JSX into template clones and targeted updates | Any runtime behaviour |

## Decisions, and why

### Fine-grained reactivity, not a virtual DOM

A virtual DOM trades work for simplicity: render everything, diff, patch. Fine-grained signals do only the work that changed. The cost is a rule to learn: read signals by calling them (`count()`), and let the compiler or an `html` function keep those places live. We accept the rule for the speed and the small size. How it compares is measured, not claimed: [BENCHMARKS.md](BENCHMARKS.md).

### One shared engine

A signal written through one copy of the engine is invisible to effects created by another. Two copies in one page would break reactivity without any error. So `js`, `store` and `web` depend on exactly their own version of `@brishstack/signals`, and packages outside this repository accept a wide range, so that a package manager can settle on one copy. The engine **warns at load time** if it finds a second.

### The engine is a linked graph

Each dependency edge is one object, held in two lists, so a re-run reuses edges in place and only changed dependencies are touched. State and kind are bit flags in one integer, and graph walks are iterative. Two designs were built behind one interface and measured against solid-js; this one was kept. Details, with the measurements: [docs/engine.md](docs/engine.md) and [docs/decisions/reactive-core-algorithm.md](docs/decisions/reactive-core-algorithm.md).

### A compiler for JSX, `html` templates without one

JSX is compiled at build time into one `<template>` per element tree, cloned once, with only the dynamic places touched afterwards. That is what makes the DOM benchmarks competitive. Pages that cannot have a build step use `html` tagged templates, which do the same thing at run time, at a cost of about 2.6 KB. JSX that is run without the compiler fails with an error, never a silent "renders once". See [docs/compiler.md](docs/compiler.md) and [docs/dom.md](docs/dom.md).

### Rendering is separate from reactivity

`js` and `signals` contain no DOM code. That keeps the engine usable on its own (a store needs only `signals`), keeps each package small, and leaves room for another renderer.

### Server rendering and hydration share the component code

`renderToString`, `renderToStringAsync` and `renderToStream` run the same components and templates with no DOM, in Node.js, Bun or Deno. Hydration is opt-in: markers are emitted only when asked, so a page that does not hydrate pays nothing. A page streams its shell first, then swaps in each `Suspense` section and its data as resources settle. See [docs/server.md](docs/server.md).

### ES modules only, with no runtime dependencies

ES2022 output, one file per source file so bundlers drop what is unused, and no CommonJS build (it would make two engine copies possible). The runtime packages have no dependencies; only the compiler has build-time ones.

### Limits are enforced, not hoped for

CI fails when core plus DOM grows past 10,240 bytes min+gzip, when the engine's geometric-mean ratio to solid-js goes above 1.00, or when coverage falls under its thresholds. A change that does not fit is changed, not allowed through by raising the limit.

## Where things are

| Path | Contents |
| --- | --- |
| `packages/signals/src/core/` | The engine: `types`, `links`, `ownership`, `runtime` |
| `packages/signals/src/` | The public API over the engine |
| `packages/core/` | `@brishstack/js` |
| `packages/store/` | `@brishstack/store` and its optional entries |
| `packages/web/src/` | `dom/`, `html/`, `server/`, hydration |
| `packages/compiler/src/` | The transform and the Vite, esbuild and `bsc` front ends |
| `bench/` | The engine and DOM benchmarks, and the comparison of seven libraries |
| `examples/` | Small applications and a server-rendered blog, each built and tested in CI |
| `docs/` | One document per part, and `decisions/` for choices that were measured |

## Not a goal

- Being a framework with routing, data fetching and conventions. Those are separate packages in the wider stack.
- Matching React's API, or running React code.
- Supporting old browsers: see [COMPATIBILITY.md](COMPATIBILITY.md).
