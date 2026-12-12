# Decision: the reactive core's graph algorithm

Date: 2026-12-12. Status: decided, the **linked** engine.

> **Update after milestone 1 (cleanup):** with the comparison over, the engine seam
> was removed. `engines/linked.ts` now lives in `src/reactive/core/` split by
> responsibility (`types.ts`, `links.ts`, `ownership.ts`, `runtime.ts`), and
> `engines/api.ts`, `graph.ts` and `test/reactive/engine-api.test.ts` are gone. The
> paths below are as they were when this was decided. See [the engine document](../engine.md).

## Question

The plan (call 6, Task 3b) builds the reactive core twice behind one internal
seam (`src/reactive/engines/api.ts`) and keeps whichever is faster against
`solid-js`, subject to the speed gate in the plan's Global Constraints: across
the benchmark scenarios, the geometric mean of (our time / Solid time) is at
most 1.0 and no scenario is above 1.25.

- **array**: the BriJS-style design. Each node keeps arrays of sources and
  observers with swap-remove slot indexes; a computation unsubscribes from
  everything before each run and re-subscribes on every read.
- **linked**: each source→computation edge is one `Link` object in two
  doubly linked lists (the source's observers and the computation's
  dependencies). A re-run walks its dependency list with a cursor and reuses
  links in place while the reads repeat, so only changed dependencies are
  touched; repeated reads in one run are de-duplicated with a per-run epoch
  stamp. State and kind are flag bits in one integer; marking and the CHECK
  walk are iterative; all nodes of a kind come from one object literal with
  a fixed field order.

Both use the same three-state (clean / check / dirty) push-pull semantics, and
both passed the entire test suite unchanged (`BS_ENGINE=array npx vitest run`
and `BS_ENGINE=linked npx vitest run`: 5 files, 59 tests each).

## Method

`bench/compare.mjs` (run by `npm run build && npm run bench`) writes each
scenario once against a small adapter, so the same graph and the same updates
run on every library:

1. one signal feeding one effect (write loop);
2. fan-out: one signal feeding 1,000 effects;
3. diamond: 1 → 2 → 1 memos → effect;
4. a chain of 1,000 memos → effect;
5. create a root with 10,000 effects reading a signal, run them, dispose it;
6. dynamic graph: 1,000 memos that switch between two sources on every
   update, summed by one effect;
7. layered grid: 100 signals, 10 layers of 100 memos each reading three
   from the layer above, 100 leaf effects; one source written per update.

Each scenario checks its result (an effect's last value or run count) so both
libraries demonstrably do the same work. Each (library, scenario) pair runs in
its own Node process with `--expose-gc`: 400 ms warm-up, 25 samples of about
20 ms (operations per sample calibrated during warm-up, GC before each
sample), median sample; three rounds interleaving the libraries, median round.
The engines were built side by side with a temporary `scripts/select-engine.mjs`
(it rewrote `graph.ts` for the build and restored it; see commit `f3900e7` to
reproduce, `node scripts/select-engine.mjs array|linked` then
`BENCH_LIBS=array,linked`).

Baseline: **solid-js 2.0.5** (the installed version; with
`@solidjs/signals` 2.0.5), loaded from
`node_modules/solid-js/dist/solid.js`, its browser build. The package's
default Node entry (`dist/server.js`) is the server build and has no
reactivity. Solid 2 defers effects until `flush()`, so each Solid update is
`set(v); flush()` (since the size and speed gates were added, the harness writes
it as `flush(() => set(v))`, which queues no microtask); ours flushes
synchronously. Effects are
`createEffect(compute, effectFn)` in Solid and `effect(() => effectFn(compute()))`
in ours.

Machine: Node v26.14.0, Apple M1, darwin arm64. Lower ratio is faster.

## Results

### Array engine against Solid (Step 1)

| scenario                                     |    array |    solid | array/solid |
|----------------------------------------------|---------:|---------:|------------:|
| 1 signal -> 1 effect (write loop)            |  0.13 us |  0.37 us |        0.36 |
| fan-out: 1 signal -> 1,000 effects           |   102 us |   144 us |        0.71 |
| diamond: 1 -> 2 -> 1                         |  0.51 us |  0.97 us |        0.53 |
| memo chain of 1,000                          |   155 us |   184 us |        0.84 |
| create and dispose 10,000 computations       |  2670 us |  1893 us |        1.41 |
| dynamic graph: 1,000 memos switching sources |   180 us |   266 us |        0.68 |
| layered grid: 10 x 100 memos, 3 reads each   | 30.91 us | 44.51 us |        0.69 |
| geometric mean                               |          |          |        0.69 |

The array engine fails the gate: its geometric mean is 0.69, but creating and
disposing computations is 1.41 (above 1.25).

### Both engines against Solid

| scenario                                     |    array |   linked |    solid | array/solid | linked/solid |
|----------------------------------------------|---------:|---------:|---------:|------------:|-------------:|
| 1 signal -> 1 effect (write loop)            |  0.13 us |  0.07 us |  0.37 us |        0.36 |         0.18 |
| fan-out: 1 signal -> 1,000 effects           |   104 us | 24.54 us |   144 us |        0.72 |         0.17 |
| diamond: 1 -> 2 -> 1                         |  0.51 us |  0.16 us |  0.98 us |        0.52 |         0.17 |
| memo chain of 1,000                          |   158 us | 42.27 us |   182 us |        0.87 |         0.23 |
| create and dispose 10,000 computations       |  2760 us |   906 us |  1805 us |        1.53 |         0.50 |
| dynamic graph: 1,000 memos switching sources |   193 us | 57.97 us |   266 us |        0.73 |         0.22 |
| layered grid: 10 x 100 memos, 3 reads each   | 32.38 us | 10.18 us | 44.39 us |        0.73 |         0.23 |
| geometric mean                               |          |          |          |        0.71 |         0.23 |

- array: geometric mean 0.71, worst scenario 1.53: **fails** the gate.
- linked: geometric mean 0.23, worst scenario 0.50: **passes** the gate.

The linked engine is 2–4× faster than the array engine in every scenario.

## What the profiles found

`node --cpu-prof` (self time) on single benchmark workers:

- **array, fan-out:** `unsubscribe` 43%, `track` 13%, GC 8%. Every effect
  re-run drops all its edges (swap-remove in 1,000-entry observer arrays) and
  pushes them back on the next read. **array, create/dispose:** `unsubscribe`
  29%, `createComputation` 18% (two arrays, a `Set` and parallel slot arrays
  per node), GC 15%, `detach` 10%. This churn is inherent to the design; it
  is what the linked engine's link reuse removes.
- **linked, create/dispose** (its weakest scenario, 0.50): `adopt` 26% (adding
  each of the 10,000 effects to its root's `children` `Set`), GC 12%,
  `runComputation` 10%, `createComputation` 6%, `cleanInner` 5%.

After the decision two fixes went in for that profile (commit "perf: keep
child owners in an intrusive list"):

- Child owners are a doubly linked list threaded through sibling fields on
  each owner, with a small `{ size, first, last }` header allocated on a
  parent's first child, instead of a `Set` per parent. `engines/api.ts` now
  types `children` as `ChildOwners` (`{ readonly size: number }`); only the
  count was ever engine-neutral.
- `cleanups` is `null` until the first cleanup is registered (`onCleanup`
  in `owner.ts` creates the array), so a computation without cleanups
  allocates no array.

Create/dispose went from 906 us to 656 us (0.50 → 0.37 of Solid). The
profile of that scenario is now spread out (`runComputation` 18%,
`cleanInner` 15%, GC 11%, `createComputation` 7%); the update scenarios are
dominated by `markObservers`, `updateIfStale`, `track` and
`runComputation`, as expected, with nothing pathological.

`node --trace-deopt` on every linked scenario shows only warm-up deopts
(on-stack replacement, insufficient feedback, field representation and
allocation-site tenuring changes) and a few "wrong map" deopts in
`track`/`markObservers`/`updateIfStale` where signals and memos (two node
shapes) meet; each happens a bounded number of times, with no deopt loops.

## Decision

Keep the **linked** engine. `src/reactive/graph.ts` re-exports
`engines/linked.ts`; `engines/array.ts`, the `BS_ENGINE` vitest alias and
`scripts/select-engine.mjs` (only needed to build two engines side by side)
are deleted. `bench/compare.mjs` now benchmarks `dist/` against Solid.

### Linked engine after the profile fixes

| scenario                                     | brishstack |    solid | brishstack/solid |
|----------------------------------------------|-----------:|---------:|-----------------:|
| 1 signal -> 1 effect (write loop)            |    0.06 us |  0.36 us |             0.17 |
| fan-out: 1 signal -> 1,000 effects           |   23.91 us |   144 us |             0.17 |
| diamond: 1 -> 2 -> 1                         |    0.16 us |  0.97 us |             0.16 |
| memo chain of 1,000                          |   46.35 us |   181 us |             0.26 |
| create and dispose 10,000 computations       |     656 us |  1790 us |             0.37 |
| dynamic graph: 1,000 memos switching sources |   60.20 us |   265 us |             0.23 |
| layered grid: 10 x 100 memos, 3 reads each   |   10.43 us | 44.33 us |             0.24 |
| geometric mean                               |            |          |             0.22 |

Speed gate: geometric mean 0.22 (≤ 1.00), worst scenario 0.37 (≤ 1.25):
**passes**.

## Notes on behaviour

The two engines agree on everything the suite pins down. Differences that no
test covers:

- Observer order: the array engine's swap-remove reorders a source's
  observers as computations re-run; the linked engine keeps links in place,
  so observers stay in subscription order.
- A memo whose fn writes a signal: the array engine starts a nested flush in
  the middle of the memo's fn when read outside a batch; the linked engine
  holds the scheduler during a lazy memo pull, so those effects run after the
  read.
- Deep graphs: the linked engine's marking and CHECK walk are iterative (a
  20,000-deep memo chain updates; the array engine overflows the stack there).
  The first pull of a never-read chain is still recursive in both (a memo's
  fn reads the next memo).
- Not implemented: letting a single-dependency effect skip the queue. Running
  it at write time would break batching and the render-before-user and
  creation-order rules the suite pins down; the flush already runs a DIRTY
  effect without stale computation ancestors directly, without the CHECK walk.
