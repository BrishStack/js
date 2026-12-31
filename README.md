<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# BrishStack js

A small library for user interfaces that updates only what changed. Components run once, and no virtual DOM compares pages.

[![npm version](https://img.shields.io/npm/v/@brishstack/web)](https://www.npmjs.com/package/@brishstack/web)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/web)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com) · [Get started](https://js.brishstack.com/docs/start) · [Tutorial](https://js.brishstack.com/tutorial) · [Playground](https://docs.brishstack.com/playground)

- **Precise updates.** A value that changes updates the text or attribute that shows it, and nothing else.
- **Small.** The core with the DOM renderer stays under 10 kB, minified and gzipped. A check fails when it grows past that.
- **JSX or plain templates.** Compile JSX with one Vite plugin, or write `html` templates with no build step at all.
- **Complete.** Async data, `Suspense`, error boundaries, stores, server rendering, streaming and hydration.
- **Safe by default.** Text is never read as markup, and script addresses are blocked.

## Install

The fastest way is a ready project:

```sh
npm create brishstack@latest
```

Or add it to a project with Vite:

```sh
npm install @brishstack/web
npm install --save-dev @brishstack/compiler vite
```

pnpm and Yarn want `@brishstack/js` and `@brishstack/signals` named too: see [Start](https://js.brishstack.com/docs/start).

```ts
// vite.config.ts
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [brishstack()] });
```

TypeScript needs two options:

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "@brishstack/js" } }
```

## A first component

```tsx
import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';

function App() {
  const [cups, setCups] = signal(1);

  return (
    <button type="button" onClick={() => setCups(cups() + 1)}>
      {cups()} cups of tea
    </button>
  );
}

render(() => <App />, document.querySelector('main')!);
```

## Packages

| Package | What it is |
| --- | --- |
| [`@brishstack/web`](https://www.npmjs.com/package/@brishstack/web) | Draws in the browser and on a server. Start here: it brings the next two |
| [`@brishstack/js`](https://www.npmjs.com/package/@brishstack/js) | Components, lists, conditions and async data |
| [`@brishstack/signals`](https://www.npmjs.com/package/@brishstack/signals) | The reactive engine alone: signals, memos and effects |
| [`@brishstack/store`](https://www.npmjs.com/package/@brishstack/store) | Stores for nested data |
| [`@brishstack/compiler`](https://www.npmjs.com/package/@brishstack/compiler) | Compiles JSX, with a Vite plugin and a command |

All five always have the same version. Use them together at one version.

## Guides

- [Values that change](https://js.brishstack.com/docs/signals), [components](https://js.brishstack.com/docs/components) and [lists](https://js.brishstack.com/docs/lists)
- [Forms](https://js.brishstack.com/docs/forms), [async data](https://js.brishstack.com/docs/async) and [stores](https://js.brishstack.com/docs/store)
- [Server rendering](https://js.brishstack.com/docs/server), [testing](https://js.brishstack.com/docs/testing) and [TypeScript](https://js.brishstack.com/docs/typescript)
- [Every function](https://js.brishstack.com/docs/reference)
- [Coming from Solid or Vue](https://js.brishstack.com/docs/from-solid-or-vue), and [how it compares](https://js.brishstack.com/docs/compare) with six other libraries

[Benchmarks](BENCHMARKS.md) says what we measured, where others are faster, and how to repeat it. [Architecture](ARCHITECTURE.md) explains how it works inside. The [examples](examples/) are small apps, in JSX and in templates.

## Status

Version `0.x`: the API can still change in a minor release, and the [changelog](https://github.com/BrishStack/js/blob/main/packages/web/CHANGELOG.md) says how. Every change is tested in Chromium, Firefox and WebKit. See [versions](https://github.com/BrishStack/js/blob/main/VERSIONING.md) and [compatibility](https://github.com/BrishStack/js/blob/main/COMPATIBILITY.md).

## Help and contributing

- Questions, problems and ideas: [how to get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md)
- Security problems: [report them in private](https://github.com/BrishStack/js/blob/main/SECURITY.md)
- Changes: [how to contribute](https://github.com/BrishStack/js/blob/main/CONTRIBUTING.md)

## License

[MIT](https://github.com/BrishStack/js/blob/main/LICENSE)
