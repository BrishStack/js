# The reactive engine

How `packages/signals/src/core/` works, for someone about to change it. The public API (`signal`, `memo`, `effect`,
`createRoot`, ...) is a thin layer over it in `packages/signals/src/signal.ts` and `packages/signals/src/owner.ts`; the store
(`packages/store/`) reaches it through `@brishstack/signals/internal` and uses `createSourceNode`, `readSource`, `writeSource`, `isTracking` and `runUpdates`. Why the engine
is built this way, with measurements, is in [the algorithm decision](decisions/reactive-core-algorithm.md).

## Modules

| Module | Owns | Module state |
| --- | --- | --- |
| `core/types.ts` | Node shapes (`Owner`, `Source`, `Computation`, `Link`, `MountEntry`), the shapes the rest of the library sees (`OwnerNode`, `SourceNode`, `EqualsFn`), `DEFAULT_PREFIX`, `NO_CHILDREN`. | none |
| `core/links.ts` | The dependency edges: `track` (subscribe the running computation, reusing links), `trimDeps` (drop links a run did not read again), `unsubscribeAll`. | none |
| `core/ownership.ts` | The owner tree: `createOwnerNode`, `adopt`, `cleanNode`, `disposeNode`, `dispatchError`, `nextUniqueId`, and the `LISTED` flag bit. | one counter: `fallbackRoot.counter`, bumped by `nextUniqueId` when no owner up the tree is a root |
| `core/runtime.ts` | Everything that writes the hot engine state: the tracking context (`currentOwner`, `currentObserver`), the hold depth, sources and computations (`createSourceNode`, `createMemoNode`, `createComputationNode`, `readSource`, `writeSource`), marking, the CHECK walk, running computations, and the scheduler (queues, `flush`, `queueMount`, `runRoot`, `runUpdates`, `untrack`). The other flag bits. | all the rest |

The boundaries follow the state. ES module imports are read-only bindings, so state written from two modules would
need accessor functions or a shared object on the hot path; instead every variable lives in the one module that
writes it. For the same reason the flag bits are defined in `runtime.ts`, not imported: V8 does not fold an imported
constant, and importing them made the diamond benchmark about 20% slower. `ownership.ts` imports `COMPUTATION` from
`runtime.ts` (a cycle that is safe because neither module uses the other's bindings while it is being evaluated).

## Nodes, states and links

- A **signal** is a `Source`: `value`, `equals`, and its observer list (`subsHead`/`subsTail`).
- A **memo** or **effect** is a `Computation`: an `Owner` and a `Source` in one object, plus `fn`, its dependency list
  (`depsHead`/`depsTail`) and `epoch` (the id of its current run).
- A plain **owner** (`createRoot`, `catchError`, a context `Provider`, a `mapArray` row) is an `Owner`: `parent`,
  `cleanups` (null until the first one), `children` (an intrusive list through `prevSibling`/`nextSibling`; owners
  that never had a child share the frozen `NO_CHILDREN`), `disposed`, `contexts`, `errorHandler`, `root`.
- A **link** is one source→computation edge, sitting in both the source's observer list and the computation's
  dependency list. `version` is the observer's `epoch` when its current run last read the source.

`flags` holds the state and the kind:

| Bits | Meaning |
| --- | --- |
| `CLEAN` 0, `CHECK` 1, `DIRTY` 2 (mask `STATE`) | Up to date / a memo upstream may have changed / a direct source changed. |
| `MEMO`, `RENDER`, `USER` (together `COMPUTATION`) | The kind: memo, render effect, user effect. |
| `RUNNING` | The computation's `fn` is on the stack. Reading a running memo throws `Cycle detected`. |
| `HAS_VALUE` | The memo has computed a value at least once. |
| `MOUNT` | The queue entry is an `onMount` callback, not a computation. |
| `LISTED` (`ownership.ts`) | The owner is in its parent's current child list. |
| `STALE_SUBS` | The node is stale but the next mark must still pass through it (see "Error handling and abort repair"). |

Every node kind is created by one object literal with a fixed field order, so V8 keeps one hidden class per kind.

## How a write propagates

`writeSource(node, next)` (a function `next` is an updater) stores the value unless `equals` says it is unchanged. If
the source has observers it bumps `writeCounter`, calls `markObservers(source, DIRTY)` and, when nothing holds the
scheduler, flushes.

`markObservers` walks the observer lists depth first with an explicit stack (`markStack`), so a long chain does not
grow the JS stack. Direct observers become `DIRTY`; everything below a memo becomes `CHECK`. When a node leaves `CLEAN`:
a memo marks its own observers, a render effect goes on `renderQueue`, a user effect on `userQueue`. A node that was
already stale stops the walk (its observers were marked already) unless it carries `STALE_SUBS`. A computation that is
running hears only from links its current run has already read (`link.version === observer.epoch`); its other links
are from the previous run.

## How a read pulls

`readSource(node)`: for a memo that is not `CLEAN` it first calls `pull` (a disposed memo keeps its last value, but
one that never ran runs once). Then, if a live computation is running, `track` subscribes it.

`pull` holds the scheduler, so effects queued by writes the memo makes run after the read, not inside the memo's fn.
A `DIRTY` memo runs directly (one stack frame less per level when a long chain is read for the first time); a `CHECK`
memo goes through `updateIfStale`. If the memo throws, the reader still subscribes to it, so it re-runs once the memo
recovers.

`updateIfStale` runs a `DIRTY` node and walks a `CHECK` node (`checkWalk`): scan its dependencies in order; a `DIRTY`
memo source runs; a `CHECK` memo source is descended into (the current node is saved on the check stack, again
explicit). When a memo that ran changes value it marks the node `DIRTY` and the scan stops: re-running reads the rest.
When the scan ends, if a memo run during it wrote a signal (`writeCounter` moved), the node's sources are scanned again,
at most `MAX_MEMO_RUNS` (100) times. Then `settleChecked` reports a failure, re-runs a `DIRTY` node, or marks it
`CLEAN`, and the node below on the stack resumes.

`track` keeps a cursor (`depsTail`) into the dependency list. A read that repeats the previous run's order reuses the
link in place; a new source is linked in after the cursor; a source already read in this run is skipped (`stamp`).
After the run, `trimDeps` drops every link after the cursor: dependencies are exactly what the last run read.

`runComputation` marks the node `CLEAN` first (so a write made by its own run marks it again), cleans its children and
cleanups if it has any, runs `fn` as current owner and observer, and trims the dependencies. A memo still stale after
its run wrote something it had read: it runs again, up to `MAX_MEMO_RUNS` times, then becomes `CLEAN` and reports
`memo keeps invalidating itself`. A memo whose value changed (by `equals`) marks its observers `DIRTY`.

## Scheduling

`holdDepth` counts what holds effects back: open roots (`runRoot`), batches (`runUpdates`), lazy pulls, and the first
run of a render effect. When it returns to 0, `flush` runs.

- A **render effect** runs immediately when created; on later updates it is queued on `renderQueue`.
- A **user effect** is queued on `userQueue` when created and when stale; at the top level, with nothing held, that
  flush happens at once, so `effect` runs before it returns.
- An **`onMount`** callback goes on `userQueue` too, so mounts and user effects run in creation order. It runs with its
  owner as current owner; a function it returns becomes a cleanup (or runs at once if the owner is already disposed).

`flush` drains in rounds. A round runs every queued render effect; only when none are queued does a round run the user
queue. Each queue swaps with a spare array while it is drained, so work queued meanwhile waits for the next round and
a flush allocates nothing. Effects run with no current observer. Each entry goes through `runTop`, which first brings
the entry's stale computation ancestors up to date, top down, so a parent re-runs (and may dispose the child) before
the child. Disposed and already `CLEAN` entries are skipped. After `MAX_FLUSH_ROUNDS` (10,000) rounds the flush aborts
with `Maximum update depth exceeded`.

## Ownership and disposal

Computations are adopted by the current owner, other owners by the parent they are created with (normally the
current owner). `cleanNode` (before a computation re-runs) disposes the
children first, first to last, then runs the cleanups last to first; every step runs even if one throws, and the first
error goes to `dispatchError` (or is thrown). A child disposed this way first offers an error from its subtree to its
own handler (a `catchError` scope inside it takes its own cleanup errors); an error it does not take, or rethrows, goes
up to the parent, and so on. Each level offers only its own handler, so no handler sees an error twice. `disposeNode` marks the node disposed, unsubscribes a computation from all
its sources, cleans it, and detaches it from its parent; it is idempotent. A computation with no children and no
cleanups skips this bookkeeping on re-run.

Under a disposed owner, new owners and computations are created disposed and are not adopted: an effect never runs, a
memo runs once (untracked, because its observer is disposed) when first read, and nothing stays live without a handle.
`onCleanup` under a disposed owner runs the cleanup at once, as `onMount` does with a cleanup returned after its owner
was disposed; if it throws, the error goes to `dispatchError` from that owner (a disposed node is detached, so usually
only its own handler is left) and is thrown to the caller when no handler takes it.

`runRoot` creates a root under the current owner, runs `fn` untracked and held. If `fn` throws, the root is disposed
(so its queued effects and mounts are skipped), work queued outside it is flushed, and the root's error is rethrown in
preference to any other.

## Error handling and abort repair

`dispatchError` walks up from a node to the nearest `errorHandler`. A handler that rethrows passes the error to the next
one out. If no handler takes the error it returns `false` and the caller throws it; if a handler rethrew and no outer
handler took that error, `dispatchError` throws it itself.

- An effect's error goes to its handler. An unhandled one does not stop the flush: the first is rethrown at the end.
- In a CHECK walk, a memo source that fails is the node's error: the other stale memo sources are still brought up to
  date, the node becomes `CLEAN` (still subscribed, so the next change retries it), and the error goes to its handler
  or up the walk.
- A memo whose run throws is not re-run even if it wrote what it read: its own error is reported. If that write left
  it stale, it gets `STALE_SUBS`, so the next write still reaches the readers that got the error.
- **Abort repair.** When a flush aborts, `discardQueues` drops the queued work: each dropped effect is left `DIRTY` with
  `STALE_SUBS`, and `flagStaleSources` gives `STALE_SUBS` to every stale memo upstream of them. The same flagging
  happens to a node in a CHECK walk when a memo run wrote a signal during its scan and the node either failed or hit
  the re-scan bound (a node that failed with no write during its scan is not flagged). Marking normally stops at a stale node; `STALE_SUBS` makes the
  next mark pass through, so the next write still reaches the effects instead of stopping at a memo left stale.

## Stack overflow

The first read of a long never-read memo chain recurses (see invariant 4), so a deep enough chain raises a
`RangeError`. It can be raised anywhere near the stack limit, including inside a `catch` or `finally` block, so a
frame's own restore step may be skipped. The engine stays usable because every frame that holds the scheduler (`pull`,
`runUpdates`, `runRoot`, the first run in `createComputationNode`) saves `holdDepth` on entry and restores that value,
not a decrement, and every frame that switches the context (`runComputation`, `runRoot`, `untrack`, `runMount`)
restores the saved owner and observer; `flush` clears `flushing` in `finally`. The outermost such frame is far from
the limit, so it puts the state back whatever the deeper frames skipped. No `try` block was added for this: these
frames already had one. A memo whose run the overflow cut short may also have skipped its own `finishRun`, so `pull`'s
`catch` clears `RUNNING` on the memo it was pulling (never a memo that is really running: `readSource` throws a cycle
error before calling `pull` for one); otherwise every later read of it would report a cycle.

The overflowed chain itself is not repaired: its memos, and the memos and effects that read it, can stop updating and
show `undefined` (a memo cut short is left `CLEAN` without a value, and its dependency list may be incomplete), without
a further error. They must be recreated. New nodes are unaffected. Tests: `carryover.test.ts` "after a stack overflow
inside the engine, a new signal and effect still work"; `overflow.test.ts` "after a stack overflow, no memo of the
overflowed chain is left reporting a cycle".

## Invariants

Each must hold after every public call. The tests named pin them (files under `packages/signals/test/`, and `memo-writes` and `carryover` under `tests/`).

1. **Glitch-free.** No computation runs with a mix of old and new values, and each runs at most once per write.
   Why: the point of the three-state algorithm. Tests: `signal.test.ts` "a → (b, c) → d: d runs once per write and
   never sees b new with c old"; `random-graph.test.ts` "after any step, every effect has seen the current value of
   what it reads (100 seeds)".
2. **Only real changes propagate.** A `CHECK` node re-runs only if a memo source's value changed. Why: memos cut off
   work. Tests: `signal.test.ts` "memo does not notify when its value is unchanged", "memo caches until a dependency
   changes".
3. **Dependencies are exactly the last run's reads.** Why: a branch no longer read must not wake the node. Test:
   `signal.test.ts` "dynamic dependencies: a memo stops tracking a branch it no longer reads".
4. **Marking and the CHECK walk do not recurse.** Why: deep graphs must not overflow the stack. (The first read of a
   never-read memo chain does recurse, one level per memo; running a `DIRTY` memo straight from `pull` keeps that
   margin.) Test: `signal.test.ts` "memo chain 1000 deep updates without stack overflow", which covers both (CI runs
   it on Node 22, the smallest stack margin).
5. **Effects never run while something holds the scheduler.** Why: batches, roots and memo reads must see a
   consistent graph. Tests: `effect.test.ts` "batch runs effects once at the end, returns fn's value; nested batches
   flush at the outermost end", "effect created inside createRoot runs after the root fn returns, after
   renderEffects".
6. **Order: render effects before user effects; user effects and mounts in creation order.** Tests: `effect.test.ts`
   "renderEffect runs immediately at creation and synchronously on update, before user effects of the same flush",
   "onMount and effect created in the same root run in creation order, after all renderEffects".
7. **A stale parent runs before its stale child.** Why: the parent may dispose the child. Tests: `effect.test.ts` "a
   stale parent effect re-runs (and disposes its child) before the child effect runs", "a stale parent renderEffect
   re-runs (and disposes its child) before the child renderEffect runs".
8. **Clean-up order: children first, then cleanups last to first, all of them even if one throws.** Tests:
   `effect.test.ts` "effect re-run disposes child roots first, then runs its own cleanups, then re-runs";
   `owner.test.ts` "cleanups run in reverse registration order on dispose", "a throwing cleanup does not stop the
   others; the error reaches catchError", "a child cleanup that disposes a later sibling during the parent dispose:
   every cleanup runs once"; `carryover.test.ts` "a child scope's cleanup error reaches that child's own catchError
   handler when the parent disposes it".
9. **Disposed nodes never run, and nothing created under a disposed owner stays live.** Tests: `effect.test.ts` "an
   effect disposed during a flush before its turn does not run"; `owner.test.ts` "work scheduled in a root that is
   disposed earlier in the same flush does not run", "an effect or renderEffect created under it never runs and holds
   nothing", "a memo created under it is computed once, when first read, and never re-runs".
10. **One error does not stop the others; the first unhandled one surfaces.** Tests: `effect.test.ts` "an effect that
    throws with no handler rethrows after the flush, and the next signal write still runs effects", "a child queued
    ahead of a parent whose memo source throws unhandled still runs, keeps reacting, and the error surfaces from the
    flush"; `owner.test.ts` "an unhandled cleanup error is thrown after the rest ran".
11. **A failed or aborted update never strands a node.** Every node left stale is reached by the next write. Tests:
    `effect.test.ts` "after a max-depth abort, the next write reaches an effect behind a memo the abort left stale",
    "an effect reading a memo that throws reports to its catchError and re-runs once the memo recovers", "when one memo
    source of an effect throws, its other memo sources are still brought up to date"; `memo-writes.test.ts` "a memo
    source that writes a signal and then throws during a CHECK walk: later writes still reach the reader".
12. **Every loop is bounded.** Why: user code that keeps writing what it reads must fail loudly, not hang. Tests:
    `effect.test.ts` "an effect that always writes a signal it reads throws /Maximum update depth exceeded/ after 10000
    flush rounds"; `memo-writes.test.ts` "a memo that never settles throws /memo keeps invalidating itself/ after a
    bounded number of runs", "two memos that write each other's source and never change value: a %s reader fails with
    /keeps invalidating/ instead of hanging"; `effect.test.ts` "a memo reading itself throws an error matching
    /Cycle detected/".
13. **A memo that writes what it read settles before its readers see it.** Tests: `memo-writes.test.ts` "a normalising
    memo read by a renderEffect: the effect sees every later write", "a memo that writes a signal while another reader
    checks its sources: the reader re-checks what it checked before".
14. **A failing root leaves nothing behind.** Its effects and mounts never run, work queued outside it still runs, and
    its own error is the one thrown. Test: `effect.test.ts` "a root whose fn throws is disposed: its effects and mounts
    never run, effects queued outside still run, and the root's error is rethrown".
15. **A CHECK walk scans every source even if a memo source disposes the node being checked.** Why: disposal clears
    the node's links, so the scan must not depend on them after running a source; the remaining stale memo sources
    would otherwise stay `DIRTY` and stop later marks. Test: `memo-writes.test.ts` "a memo source that disposes its
    reader during a CHECK walk: the scan still visits the next source".

Not pinned by a unit test but guarded by `npm run bench` and `npm run size`: steady-state updates allocate nothing
(links are reused, queues swap with spares), one hidden class per node kind, and no accessor calls or imported
constants on the hot path.
