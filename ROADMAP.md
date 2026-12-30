# Roadmap

Where this repository is, what comes next, and what we have decided not to do.

This is a plan, not a promise. It has no dates, because dates for a small project are guesses. Order matters more than timing: nothing later starts to count until what is before it is true.

## Where we are

**Nothing is published yet.** All five packages are at `0.0.0`. This repository becomes public with the first release.

The five packages are feature-complete for a first release:

| Milestone | State |
| --- | --- |
| Reactive core (`signals`, `js`) and the store | Done |
| DOM layer: `html` templates, JSX element types, control flow, portals, `Dynamic` | Done |
| Compiler: JSX to direct DOM code, plugins for Vite, Rollup, esbuild and Bun, the `bsc` command | Done |
| Async: `Suspense`, `resource`, `lazy`, `ErrorBoundary` | Done |
| Server rendering (string, async and streaming), hydration, resource data | Done |

Checks run on every pull request: unit and browser tests (about 800 runs across Chromium, Firefox and WebKit), coverage thresholds, a size gate, speed gates against SolidJS 2, Node.js 22, 24 and 26 with TypeScript 5 and 7, and server rendering in Node.js, Bun and Deno. See [COMPATIBILITY.md](COMPATIBILITY.md) and [BENCHMARKS.md](BENCHMARKS.md).

## Before the first release (0.1.0)

The code works. What is missing is the evidence and the surroundings a stranger needs to decide to trust it.

| Item | State |
| --- | --- |
| Policies: governance, versioning, compatibility, security, benchmarks | Written (this repository) |
| Architecture and rationale documented | Written: [ARCHITECTURE.md](ARCHITECTURE.md) |
| Documentation site, built with `@brishstack/press` | Built. It goes online with the release |
| Online playground | Built, as a part of the documentation. It goes online with it |
| Benchmarks against React, Vue, Preact, Svelte, Angular and SolidJS, with size, start-up, updates and memory, and the raw results | Done: [BENCHMARKS.md](BENCHMARKS.md#seven-libraries). Hydration is still missing |
| Larger example applications | Done: a dashboard, a shop and an admin panel, in the documentation. The small ones are in [examples](examples) |
| Safari on iOS 16 checked on a real device or simulator | Not done |
| A way for early users to give feedback | Done: [Help and feedback](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) |
| First publish of each package to npm | Waiting for the items above |

## Toward 1.0

A package becomes `1.0.0` when, as decided in [DECISIONS.md](https://github.com/BrishStack/.github/blob/main/DECISIONS.md) (16):

- it is written in TypeScript, with its types checked in CI;
- it passes browser tests in Chromium, Firefox and WebKit;
- it is documented on the docs site;
- BrishCore, the first application built on it, has run on the published version for at least a month.

Between `0.1.0` and `1.0.0`, minor releases may break the API, each break listed in the changelog ([VERSIONING.md](VERSIONING.md)). Real use is expected to change the API; that is what `0.x` is for.

## After 1.0

The rest of the stack is built on these packages, in other repositories: `css`, `primitives`, `icons`, `ui`, `router` and `press` exist and wait for their first release, and a block editor comes after them. See the [roadmap of all packages](https://github.com/BrishStack/.github/blob/main/ROADMAP.md).

Other renderers (native, canvas, terminal) are possible, because `@brishstack/js` contains no DOM code. None is planned.

## What we are not going to do

- **No CommonJS build.** It would allow two copies of the engine in one application, and silently break reactivity.
- **No support for old browsers** outside the window in [COMPATIBILITY.md](COMPATIBILITY.md).
- **No React compatibility layer.** The model is different on purpose.
- **No virtual DOM.** Compiled templates and fine-grained updates are the design; see [ARCHITECTURE.md](ARCHITECTURE.md).
- **No raising of the size or speed limits to make a change fit.**
- **No PHP-native rendering.** Server rendering runs in Node.js, Bun and Deno. A PHP renderer would be a separate product.

## How to influence it

Open an issue describing the problem you have, not only the feature you want. Evidence from real use (a reproduction, a measurement, a page that broke) moves an item up. Design changes to a public API start as an issue before any code: see [GOVERNANCE.md](GOVERNANCE.md).
