# Benchmarks

What we measure, what we claim, what we do not claim, and how to check it yourself.

Numbers from one machine are indications, not guarantees. Run the benchmarks on yours.

## What we claim

1. **The reactive engine is faster than SolidJS 2 on graph operations.** On the micro-benchmarks in [`bench/compare.mjs`](bench/compare.mjs) the geometric mean of our time divided by solid-js's is **0.23** (about four times faster), and the worst scenario is **0.39**.
2. **DOM updates are on par with SolidJS 2.** On the table benchmark in [`bench/dom`](bench/dom), `html` templates and JSX output are within a few percent of SolidJS 2's compiled output, and the slowest scenario is about 10% behind.
3. **The runtime is small and its size is held to a limit.** Core plus DOM is 10,115 bytes min+gzip, against a limit of 10,240.

These are gated in CI, so a change that breaks one fails the build.

## What we do not claim

- We make **no claim about page-level or real-application performance.** These are micro-benchmarks and a table benchmark.
- We have **not compared against React, Vue, Angular, Preact or Svelte.** The only comparison is SolidJS 2, because it uses the same fine-grained model. A broader suite, with those frameworks and with memory, start-up and hydration measurements, is planned (see [ROADMAP.md](ROADMAP.md)) and does not exist yet.
- We have **not submitted** to [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark).
- The results are **not independently reviewed.** We wrote the benchmarks and chose the scenarios.

## Results

Measured on 2026-12-23: Apple M1, macOS, Node.js 26.15.0, headless Chromium 160, solid-js 2.0.5 and `@solidjs/web` 2.0.5. Ratios are ours divided by SolidJS's; below 1.00 means faster.

### Reactive engine (`npm run bench`)

Median time per update, 3 rounds of 25 samples of about 20 ms each.

| Scenario | BrishStack | solid-js | Ratio |
| --- | ---: | ---: | ---: |
| 1 signal → 1 effect (write loop) | 0.07 µs | 0.36 µs | 0.18 |
| Fan-out: 1 signal → 1,000 effects | 22.30 µs | 145 µs | 0.15 |
| Diamond: 1 → 2 → 1 | 0.18 µs | 0.97 µs | 0.19 |
| Memo chain of 1,000 | 54.61 µs | 181 µs | 0.30 |
| Create and dispose 10,000 computations | 704 µs | 1,796 µs | 0.39 |
| Dynamic graph: 1,000 memos switching sources | 61.65 µs | 271 µs | 0.23 |
| Layered grid: 10 × 100 memos, 3 reads each | 10.90 µs | 44.03 µs | 0.25 |
| **Geometric mean** | | | **0.23** |

Gates: geometric mean at most 1.00, worst scenario at most 1.25.

### DOM (`npm run bench:dom`)

Median of 15 samples per round, 3 rounds, with a forced layout in every timed operation. The markup is checked equal to SolidJS's after each of 12 steps.

| Scenario | solid | `html` | `web` | `jsx` | html/solid | web/solid | jsx/solid |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Create 1,000 rows | 16.6 ms | 17.0 ms | 16.8 ms | 16.9 ms | 1.02 | 1.01 | 1.01 |
| Create 10,000 rows | 179.5 ms | 185.1 ms | 179.1 ms | 189.7 ms | 1.03 | 1.00 | 1.06 |
| Update every 10th of 1,000 | 5.94 ms | 5.98 ms | 5.27 ms | 4.79 ms | 1.01 | 0.89 | 0.81 |
| Select one of 1,000 | 0.23 ms | 0.14 ms | 0.11 ms | 0.11 ms | 0.64 | 0.47 | 0.47 |
| Swap two of 1,000 | 1.37 ms | 1.44 ms | 1.43 ms | 1.38 ms | 1.06 | 1.04 | 1.01 |
| Remove one of 1,000 | 1.93 ms | 2.01 ms | 2.15 ms | 2.13 ms | 1.04 | 1.11 | 1.10 |
| Clear 1,000 | 2.29 ms | 2.49 ms | 2.29 ms | 2.30 ms | 1.09 | 1.00 | 1.01 |
| **Geometric mean** | | | | | **0.97** | **0.90** | **0.89** |

`html` and `jsx` are gated (geometric mean at most 1.10, worst scenario at most 1.35); `web` is reported only. The scenarios are create, update, select, swap, remove and clear on table rows. They do not include replace-all or append.

### Size (`npm run size`)

Minified and gzipped, level 9.

| Bundle | Size | Limit |
| --- | ---: | ---: |
| Core + DOM (every export of `@brishstack/js` and `@brishstack/web`) | 10,115 B | 10,240 B |
| Store, on top of core + DOM | 2,620 B | 3,072 B |
| `html` templates, on top of core + DOM | 2,589 B | 3,072 B |
| `store/persist`, on top of the store | 556 B | 1,536 B |
| `store/define`, on top of the store | 550 B | 1,536 B |
| `store/devtools`, on top of the store | 387 B | 1,536 B |
| `js/async`, on top of core + DOM | 1,006 B | 1,536 B |
| `web/hydrate`, on top of core + DOM | 362 B | 1,536 B |

Core plus DOM is 125 bytes under its limit. Limits are not raised to make a change fit.

## How to reproduce

```sh
git clone https://github.com/BrishStack/js.git
cd js
npm ci
npx playwright install chromium   # the DOM benchmark needs it
npm run build
npm run bench        # reactive engine against solid-js
npm run bench:dom    # table benchmark against SolidJS 2, in Chromium
npm run size         # bundle sizes
```

Run each a few times and close other applications; timings move by a few percent between runs. The benchmark code is in [`bench/`](bench), and the reasoning for the engine design, with the comparison that chose it, is in [docs/decisions/reactive-core-algorithm.md](docs/decisions/reactive-core-algorithm.md).

## If you find a flaw

A scenario that favours us, a measurement mistake or a missing comparison is a bug in this document. Open an issue with the details; corrections are published in this file, not removed.
