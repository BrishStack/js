# Benchmarks

What we measure, what we claim, what we do not claim, and how to check it yourself.

Numbers from one machine are indications, not guarantees. Run the benchmarks on yours.

## What we claim

1. **The reactive engine is faster than SolidJS 2 on graph operations.** On the micro-benchmarks in [`bench/compare.mjs`](bench/compare.mjs) the geometric mean of our time divided by solid-js's is **0.23** (about four times faster), and the worst scenario is **0.39**.
2. **An app starts small.** The same table app is 7.0 kB with us, 7.5 with Preact, 14 to 15 with Solid and Svelte, 25 with Vue, 38 with Angular and 68 with React ([seven libraries](#seven-libraries)).
3. **DOM updates are on par with SolidJS 2.** On the table benchmark in [`bench/dom`](bench/dom), `html` templates and JSX output are within a few percent of SolidJS 2's compiled output, and the slowest scenario is about 10% behind.
4. **The runtime is small and its size is held to a limit.** Core plus DOM is 9,968 bytes min+gzip, against a limit of 10,240.

The first, third and fourth are gated in CI, so a change that breaks one fails the build. The second is measured by hand.

## What we do not claim

- We make **no claim about page-level or real-application performance.** These are micro-benchmarks and a table benchmark.
- We do **not claim to be the fastest.** In the comparison of [seven libraries](#seven-libraries), Solid is a little faster than we are in five of nine updates, and Preact starts as fast.
- We have **not compared drawing on a server, or hydration,** and not on a real phone.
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

### Seven libraries

The same two small apps, written for each library as its own guide does: a button that counts, and a table with rows to add, change, choose, swap and remove. Measured on 2026-12-30 on the same Apple M1 with 8 GB, in headless Chromium 160. Versions: react 19.3.1 with react-dom 19.3.1, preact 11.3.0, vue 3.5.48, svelte 5.64.0, solid-js 2.0.6 with @solidjs/web 2.0.6, @angular/core 22.3.4, and our own code of that day. Lower is better everywhere.

|  | Counter, kB | Table, kB | Start, ms | Memory with 10,000 rows, MB | After clearing, MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| BrishStack | 4.9 | 7.0 | 20.8 | 9.8 | 1.59 |
| Angular | 32.4 | 37.9 | 36.2 | 14.6 | 2.23 |
| Preact | 5.5 | 7.5 | 20.6 | 21.7 | 1.39 |
| React | 67.2 | 67.8 | 57.0 | 16.4 | 2.45 |
| Solid | 11.4 | 14.4 | 22.9 | 11.3 | 1.63 |
| Svelte | 11.0 | 15.3 | 23.3 | 14.6 | 1.70 |
| Vue | 24.1 | 25.0 | 27.5 | 16.8 | 1.67 |
| By hand | 0.1 | 0.8 | 17.4 | 2.3 | 1.25 |

| ms | BrishStack | Angular | Preact | React | Solid | Svelte | Vue | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Create 1,000 rows | 15.8 | 17.1 | 19.8 | 18.4 | 15.8 | 16.8 | 16.9 | 15.7 |
| Create 10,000 rows | 171.0 | 180.8 | 208.5 | 301.2 | 167.0 | 178.3 | 180.5 | 179.2 |
| Replace all 1,000 | 17.8 | 20.3 | 23.5 | 22.2 | 17.9 | 18.8 | 18.8 | 17.3 |
| Add 1,000 to 1,000 | 19.0 | 19.7 | 22.4 | 20.0 | 17.5 | 18.9 | 18.8 | 17.4 |
| Change every 10th of 1,000 | 4.04 | 4.41 | 4.89 | 4.75 | 4.05 | 4.39 | 4.56 | 4.02 |
| Select one of 1,000 | 0.09 | 0.27 | 0.36 | 0.48 | 0.21 | 0.60 | 0.27 | 0.01 |
| Swap two of 1,000 | 2.04 | 1.95 | 2.32 | 17.0 | 1.87 | 2.29 | 2.26 | 1.56 |
| Remove one of 1,000 | 1.91 | 2.07 | 2.23 | 2.52 | 1.76 | 2.13 | 2.46 | 1.51 |
| Clear 1,000 | 2.50 | 2.93 | 2.41 | 3.25 | 2.26 | 2.53 | 2.62 | 1.86 |

What to read in it:

- **Size is where we stand out.** Only Preact is as small. The size is that of the whole script of the app, compressed with gzip.
- **In updates, most are close.** Much of each time is the browser's own work, which nobody can save: see the last column. **Solid is faster than we are in five of the nine lines,** by 2 to 10%, and in the same five in both runs. Three are level, and we are ahead in choosing a row, where both need less than a quarter of a millisecond.
- **A difference under 10% says little** when only one run shows it. Between two full runs, half of the numbers moved by less than 2%, and the largest by 11%.
- **React needs long for a swap,** because it moves nearly all the rows between the two. It takes about 75% longer than we do for 10,000 rows, and 5 to 35% for most other lines. A person sees none of this in a table of 20 rows.
- **Preact is behind us in creating rows and in memory,** and gives more of it back after clearing.
- **"By hand" is not a rival.** It is the same app without any library, to show how much is left to save. Its one odd line is 10,000 rows, where it is not the fastest. We have not looked into why.

How it is measured:

- Each app is built with its library's own tool, as that sets itself up: Vite with the official plugin, and Angular's own command.
- Before anything is timed, the page has to show the same table in all eight after each of 11 steps, clicks included.
- **Updates:** 5 rounds, each in a new page and in another order, with 5 runs to warm up and 10 that count. Garbage is collected before each. A time ends when the browser has worked out the layout. Libraries that collect updates for later are told to do them now (`flushSync`, `nextTick`, `flush`, `tick`).
- **Start:** from the text of the script to a button on the page, on a processor slowed down 4 times, as in a cheap phone. The download is not in it. The median of 15.
- **Memory:** the JavaScript heap after collecting garbage, the median of 5. What the browser itself keeps for the rows is not in it.

Every sample of both runs is in [`bench/libraries/results`](bench/libraries/results), and the apps are in [`bench/libraries/apps`](bench/libraries/apps). Do you know a library better than we do, and is its app not as you would write it? Please tell us.

### Size (`npm run size`)

Minified and gzipped, level 9.

| Bundle | Size | Limit |
| --- | ---: | ---: |
| Core + DOM (every export of `@brishstack/js` and `@brishstack/web`) | 9,968 B | 10,240 B |
| Store, on top of core + DOM | 2,635 B | 3,072 B |
| `html` templates, on top of core + DOM | 2,580 B | 3,072 B |
| `store/persist`, on top of the store | 549 B | 1,536 B |
| `store/define`, on top of the store | 548 B | 1,536 B |
| `store/devtools`, on top of the store | 377 B | 1,536 B |
| `js/async`, on top of core + DOM | 1,106 B | 1,536 B |
| `web/hydrate`, on top of core + DOM | 1,073 B | 1,536 B |

Core plus DOM is 272 bytes under its limit. Limits are not raised to make a change fit.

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

cd bench/libraries   # the seven libraries, about 10 minutes
npm ci
npm run bench
```

Run each a few times and close other applications; timings move by a few percent between runs. The benchmark code is in [`bench/`](bench), and the reasoning for the engine design, with the comparison that chose it, is in [docs/decisions/reactive-core-algorithm.md](docs/decisions/reactive-core-algorithm.md).

## If you find a flaw

A scenario that favours us, a measurement mistake or a missing comparison is a bug in this document. Open an issue with the details; corrections are published in this file, not removed.
