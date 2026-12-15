# The compiler

`@brishstack/compiler` turns JSX into calls to `@brishstack/web`: each tree of elements becomes one
`<template>` that is cloned, and only the places that can change are touched again. It is a build
tool; nothing of it reaches the browser.

## Setting up

```js
// vite.config.js (the same plugin works in Rollup)
import brishstack from '@brishstack/compiler/vite';
export default { plugins: [brishstack()] };
```

```js
// esbuild, and Bun from '@brishstack/compiler/bun'
import brishstack from '@brishstack/compiler/esbuild';
await build({ entryPoints: ['src/main.tsx'], bundle: true, plugins: [brishstack()] });
```

```sh
bsc src --out-dir dist   # a library: one output file for each source file
```

Every plugin takes `{ generate, moduleName }`. `generate: 'server'` writes elements as HTML strings
for [server rendering](server.md), with the helpers from `@brishstack/web/server`; the Vite plugin
chooses it by itself in a server build (Vite's `ssr`, and Vitest's `node` environment). `moduleName`
names another module to take the helpers from.

TypeScript only checks the types: `@brishstack/tsconfig` sets it up. An app needs `@brishstack/js`,
`@brishstack/web` and `@brishstack/signals`.

## What is live

Write reactive code one way: call your signals. The compiler looks at each `{…}`:

| The expression | Compiled to |
|---|---|
| Calls something or reads a property: `{count()}`, `{user.name}`, `{a() + 1}` | Kept live |
| A name, a literal or a function: `{title}`, `{2}`, `{() => …}` | Read once. A signal passed without calling it is still live as a child |

For a component, a live prop is a getter: `props.name` reads the current value. Read props where you
use them; destructuring them reads each once.

`{ready() && <List />}` and `{a() ? <X /> : <Y />}` build the branch again only when the condition
flips between truthy and falsy.

## Attributes

| Written | Does |
|---|---|
| `class`, `classList`, `style` | A string; an object of booleans; a string or an object |
| `onClick` | Delegated for the events `html` delegates, otherwise a listener on the element |
| `on:my-event` | A native listener with the exact name |
| `ref={el}` | Assigns a variable or property, calls a function, or sets `.current` |
| `use:name={value}` | Calls the directive `name(element, () => value)` |
| `prop:name`, `attr:name` | Sets a property or an attribute |
| `innerHTML`, `textContent` | Sets the property. `innerHTML` parses markup: never give it user input |
| `{...props}` | Spread, following the rules of `spread`: it never parses markup |

## Errors it reports

- Markup the HTML parser would rearrange, such as `<tr>` directly in `<table>` or `<div>` in `<p>`.
- An `on…` attribute written as a string.
- `{...children}` spread as children, and `await` or `yield` inside JSX.

## Limits

- The browser renders a server-rendered page again: hydration is a later milestone.
- `bsc` writes ES modules and refuses CommonJS sources.
- A component whose root is `<a>`, `<title>`, `<style>`, `<script>` or `<font>` makes an HTML element, also inside SVG.
- `{...spread}` of a function call on a component is read once.
- Each element with a live attribute gets one effect per such attribute.
- An event handler is read once, when the element is made.
- A JSX root `<a>` inside SVG is made as HTML: write it inside its `<svg>`, or wrap it in `<g>`.
- A live `class` replaces the whole attribute, so combine it with `classList` only when `class` is fixed.
