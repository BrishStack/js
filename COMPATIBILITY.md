# Compatibility

What the packages are built for, what is tested, and what is not.

"Supported" below means we run it in CI and fix bugs in it. "Expected to work" means it should, but nothing checks it.

## Browsers

Supported: the last two versions of Chrome, Edge, Firefox and Safari, and Safari on iOS 16 and later.

| Environment | How it is checked |
| --- | --- |
| Chrome, Chromium-based browsers (including Edge) | Chromium in CI (Playwright) |
| Firefox | Firefox in CI (Playwright) |
| Safari (macOS, iOS) | WebKit in CI (Playwright, on Linux) |

What this does not cover:

- **Microsoft Edge** is not run itself. It uses Chromium, so it is expected to behave the same.
- **Safari on iOS 16** is not run on a device or simulator. WebKit in Playwright is the closest we test. A problem that appears only on iOS 16 is a bug we will fix, but CI will not catch it first.
- Internet Explorer and browsers older than the window above are not supported.

About 265 tests run in each of the three engines (about 800 in total), including real focus, keyboard and layout behaviour, and a server-rendered page being taken over by hydration.

## Server rendering

`@brishstack/web/server` renders in **Node.js 22 and later**, **Bun** (1.x) and **Deno** (2.x). CI renders the same page in each and compares the result. Node.js 20 is not supported: it reached end-of-life in April 2026.

## Node.js for building and testing

Every package declares `"node": ">=22"`. CI runs Node.js 22, 24 and 26.

## TypeScript

CI type-checks the packages and their tests with **TypeScript 5** and **TypeScript 7** (the newest release of each). Other versions are not tested. Types are emitted by `tsc`, never written by hand.

The recommended setup is a single line:

```json
{ "extends": "@brishstack/tsconfig" }
```

It targets ES2022 with `"jsx": "react-jsx"` and `jsxImportSource` set to `@brishstack/js`. That is TypeScript's name for the automatic JSX runtime; nothing from React is used.

## Module format

**ES modules only**, ES2022 output, with an `exports` map and `.d.ts` files. There is no CommonJS build: it would double the output and allow two copies of the reactive engine in one application, which silently breaks reactivity. From CommonJS, use dynamic `import()`.

## Build tools

JSX needs the compiler, `@brishstack/compiler`, which has plugins for **Vite**, **Rollup**, **esbuild** and **Bun**, and a command-line tool, `bsc`. Pages without a build step can use `html` tagged templates from `@brishstack/web/html` instead.

What is checked: the **Vite** plugin builds the repository's example applications in CI. The **esbuild** plugin and the **`bsc`** command are covered by a test that builds a project with each, and by a check that the packed packages install and run. The **Rollup** entry is the same code as the Vite plugin, and the **Bun** entry is the same code as the esbuild plugin (Bun's plugin interface matches esbuild's); neither is run through its own bundler in CI.

## Other frameworks and renderers

- The packages do not depend on React, Vue or any other framework, and are **not** drop-in replacements for them. The API follows the signals-and-components model, not hooks or a virtual DOM.
- `@brishstack/js` contains no DOM code. `@brishstack/web` is the DOM renderer, and the only one today.
- Using BrishStack inside another framework's tree is not a goal and is not tested.

## Styling

Components emit no styles. [`@brishstack/css`](https://github.com/BrishStack/css) is the companion styling package, with its own [compatibility notes](https://github.com/BrishStack/css/blob/main/COMPATIBILITY.md).

## Reporting a compatibility problem

Open an issue with the environment (browser and version, Node.js, bundler, TypeScript) and a minimal reproduction. A problem in a supported environment is treated as a bug.
