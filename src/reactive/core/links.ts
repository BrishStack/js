/**
 * The dependency graph's edges. Each source→computation edge is one `Link` that sits
 * in two doubly linked lists: the source's observers (`subsHead`/`subsTail`) and the
 * computation's dependencies (`depsHead`/`depsTail`). A re-run walks its dependency
 * list with a cursor and reuses links in place while the reads repeat, so only changed
 * dependencies are touched and steady-state updates allocate nothing.
 *
 * Pure list operations: no module state.
 */
import type { Computation, Link, Source } from './types.js';

/**
 * Subscribe the running `observer` to `source`. Reads that repeat the previous run's
 * order reuse its links in place; a source already read in this run is skipped.
 */
export function track(source: Source, observer: Computation): void {
  const prev = observer.depsTail;
  if (prev !== null && prev.source === source) return;
  const epoch = observer.epoch;
  if (source.stamp === epoch) return;
  source.stamp = epoch;
  const next = prev !== null ? prev.nextDep : observer.depsHead;
  if (next !== null && next.source === source) {
    next.version = epoch;
    observer.depsTail = next;
    return;
  }
  // A new dependency: insert it after the cursor (before the not yet confirmed links).
  const tail = source.subsTail;
  const link: Link = {
    source,
    observer,
    prevSub: tail,
    nextSub: null,
    prevDep: prev,
    nextDep: next,
    version: epoch,
  };
  if (tail !== null) tail.nextSub = link;
  else source.subsHead = link;
  source.subsTail = link;
  if (prev !== null) prev.nextDep = link;
  else observer.depsHead = link;
  if (next !== null) next.prevDep = link;
  observer.depsTail = link;
}

/** Remove `link` from its source's observer list. */
function unlinkSub(link: Link): void {
  const source = link.source;
  const prevSub = link.prevSub;
  const nextSub = link.nextSub;
  if (prevSub !== null) prevSub.nextSub = nextSub;
  else source.subsHead = nextSub;
  if (nextSub !== null) nextSub.prevSub = prevSub;
  else source.subsTail = prevSub;
}

/** After a run, drop the dependencies it did not read again (every link after the cursor). */
export function trimDeps(node: Computation): void {
  const tail = node.depsTail;
  let link = tail !== null ? tail.nextDep : node.depsHead;
  if (link === null) return;
  if (tail !== null) tail.nextDep = null;
  else node.depsHead = null;
  while (link !== null) {
    const next: Link | null = link.nextDep;
    unlinkSub(link);
    link.nextDep = null;
    link = next;
  }
}

/** Remove `node` from every source it reads. */
export function unsubscribeAll(node: Computation): void {
  let link = node.depsHead;
  node.depsHead = null;
  node.depsTail = null;
  while (link !== null) {
    const next: Link | null = link.nextDep;
    unlinkSub(link);
    link.nextDep = null;
    link = next;
  }
}
