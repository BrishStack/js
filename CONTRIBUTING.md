# Contributing

Thank you for helping. This file covers setup, the scripts, and the rules every change has to meet.
Before changing anything under `packages/signals/src/core/`, read [the engine document](docs/engine.md):
it lists the modules, the algorithm and the invariants the tests pin down.

## Setup

Node 22 or later (CI runs 22, 24 and 26).

```sh
git clone <your fork>
cd js
npm ci
npm test
```

The repository holds several packages under `packages/`. Dependencies point one way: `signals` ← `js` ← `web`,
and `signals` ← `store`. `tests/layering.test.ts` fails on an import against that direction. `compiler` is a build tool and imports none of them.

## Scripts

| Script | What it does |
| --- | --- |
| `npm test` | Run the unit tests (Vitest): the `node` project, and the `dom` project (`packages/web/test/`, happy-dom). |
| `npm run test:browser` | Run `packages/web/test/`, including `browser/`, in Chromium, Firefox and WebKit (Vitest browser mode, Playwright). Install the browsers once with `npx playwright install chromium firefox webkit`. |
| `npm run coverage` | Run the `node` and `dom` tests with V8 coverage; fails below the thresholds in `vitest.config.ts`. Reports go to `coverage/`. |
| `npm run typecheck` | Type-check every package and the tests. Set `TSC=/path/to/tsc` to check with another TypeScript (CI checks 5 and 7). |
| `npm run build` | Compile each package's `src` to its `dist/`. |
| `npm run check:packed` | Install the packed packages into an empty project and check them. Build first. |
| `npm run lint` | Lint with Biome. |
| `npm run format` | Format with Biome (writes files). |
| `npm run check` | Lint and check formatting with Biome, without writing; warnings fail too. CI runs this. |
| `npm run bench` | Speed gate against solid-js. Build first. |
| `npm run size` | Min+gzip size gate. Build first. |

Before you push, run:

```sh
npm run check && npm test && npm run coverage && npm run typecheck && npm run build && npm run size && npm run bench
```

and, when you change `packages/web/`, `npm run test:browser`.

## Tests first

Write the failing test before the fix or the feature, and see it fail for the reason you expect.
A bug fix comes with a test that fails without it. Do not change an existing assertion to make a
change pass: if a behaviour really has to change, say so in the pull request and in the README.

## Gates

CI fails a pull request when any of these fails:

- **Speed** (`npm run bench`): against solid-js on the scenarios in `bench/compare.mjs`, the
  geometric mean of the time ratios must be at most 1.00 and the worst scenario at most 1.25.
  Benchmarks are noisy: run twice before trusting a small change, and say in the pull request
  what you measured if a scenario got slower.
- **Size** (`npm run size`): core+DOM (every export of `@brishstack/js` and `@brishstack/web`,
  bundled together) at most 10240 B min+gzip, and the store at most
  3072 B on top of it, and each optional store entry at most 1536 B on top of the store. Do not raise a limit to make a change fit.
- **Coverage** (`npm run coverage`): the thresholds in `vitest.config.ts`.
- **Lint and format** (`npm run check`). Mechanical reformats go in their own commit, listed in
  `.git-blame-ignore-revs` (run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once).
- **Types**: TypeScript 5 and 7, on Node 22, 24 and 26.

## Sign-off (DCO)

Every commit must be signed off under the [Developer Certificate of Origin](https://developercertificate.org/):

```sh
git commit -s
```

This adds `Signed-off-by: Your Name <you@example.com>`, matching the commit author. CI checks
every commit in a pull request. To sign off commits you already made:
`git rebase --signoff <base>` and then `git push --force-with-lease`.

## Releases

See [docs/releasing.md](docs/releasing.md). Each pull request that changes a package adds a changeset
(`npm run changeset`).

Before any release is pushed, the full CI matrix (Node 22, 24 and 26 with TypeScript 5 and 7)
and the release toolchain job (npm@latest: `npm ci`, test, build, `check:packed`, `npm pack --dry-run --workspaces`) must be
green on the commit being released. A release is never pushed on a red or partial run.
