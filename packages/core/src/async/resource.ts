/**
 * A value that arrives later. Built on signals: nothing in the engine knows about it, so reading
 * and writing signals cost what they did.
 */
import {
  batch,
  getOwner,
  onCleanup,
  renderEffect,
  signal,
  untrack,
  useContext,
  type Accessor,
} from '@brishstack/signals';
import { captureServerRender, withServerRender } from './server.js';
import { BoundaryContext, type Boundary } from './suspense-context.js';

export type ResourceState = 'unresolved' | 'pending' | 'ready' | 'refreshing' | 'errored';

export interface Resource<T> {
  /** The value; after a failed fetch it throws the error. */
  (): T;
  readonly state: ResourceState;
  /** True while a fetch runs. */
  readonly loading: boolean;
  /** Why the last fetch failed. */
  readonly error: unknown;
}

export interface ResourceActions<T> {
  /** Fetch again with the current source. The value stays until the new one arrives. */
  refetch(): void;
  /** Write the value by hand; a fetch under way is dropped. */
  mutate(value: T): void;
}

export interface FetchInfo {
  /** Aborted when the request is no longer wanted. */
  signal: AbortSignal;
}

export type Fetcher<S, T> = (source: S, info: FetchInfo) => T | PromiseLike<T>;

type Source<S> = Accessor<S | false | null | undefined>;

export interface ResourceOptions {
  /**
   * Names the value for server rendering: the server sends it with the page, and while the browser
   * hydrates, a resource with the same key starts from it instead of fetching. It must survive JSON.
   */
  key?: string;
}

export function resource<T>(
  fetcher: (info: FetchInfo) => T | PromiseLike<T>,
  options: ResourceOptions & { initialValue: T },
): [Resource<T>, ResourceActions<T>];
export function resource<T>(
  fetcher: (info: FetchInfo) => T | PromiseLike<T>,
  options?: ResourceOptions,
): [Resource<T | undefined>, ResourceActions<T>];
export function resource<S, T>(
  source: Source<S>,
  fetcher: Fetcher<S, T>,
  options: ResourceOptions & { initialValue: T },
): [Resource<T>, ResourceActions<T>];
export function resource<S, T>(
  source: Source<S>,
  fetcher: Fetcher<S, T>,
  options?: ResourceOptions,
): [Resource<T | undefined>, ResourceActions<T>];
export function resource(
  first: unknown,
  second?: unknown,
  third?: ResourceOptions & { initialValue?: unknown },
): unknown {
  const sourced = typeof second === 'function';
  const source = sourced ? (first as Source<unknown>) : undefined;
  const fetcher = sourced
    ? (second as Fetcher<unknown, unknown>)
    : (_: unknown, info: FetchInfo) => (first as (info: FetchInfo) => unknown)(info);
  const options = (sourced ? third : second) as (ResourceOptions & { initialValue?: unknown }) | undefined;
  const key = options?.key;
  // Capture the originating render's `{ pending, data }` bag at creation time so async
  // resolutions and chained/dependent resources stay isolated to their own render.
  const render = captureServerRender();
  // Where the server writes the value, or where hydration finds it.
  const data = key === undefined || !render ? null : render.data;
  const pending = render ? render.pending : null;
  const sent = data !== null && Object.hasOwn(data, key!);

  const [value, setValue] = signal<unknown>(sent ? data[key!] : options?.initialValue);
  const [state, setState] = signal<ResourceState>(sent ? 'ready' : 'unresolved');
  const [error, setError] = signal<unknown>(undefined);
  // Whether there is a value to show while another is fetched.
  let has = sent || (options !== undefined && 'initialValue' in options);
  // A value sent with the page is not fetched again when the resource starts.
  let skip = sent;
  let request = 0;
  let controller: AbortController | undefined;
  let disposed = false;
  // The boundaries waiting for the first value, with how many readers under each still want it.
  const waiting = new Map<Boundary, { readers: number; done: () => void }>();

  const release = () => {
    for (const hold of waiting.values()) hold.done();
    waiting.clear();
  };
  /** Hold `boundary` back for as long as what reads this now lives. */
  const holdBack = (boundary: Boundary) => {
    let hold = waiting.get(boundary);
    if (!hold) waiting.set(boundary, (hold = { readers: 0, done: boundary.wait() }));
    if (!getOwner()) return;
    const mine = hold;
    mine.readers++;
    onCleanup(() => {
      if (--mine.readers > 0 || waiting.get(boundary) !== mine) return;
      waiting.delete(boundary);
      mine.done();
    });
  };
  const drop = () => {
    request++;
    controller?.abort();
    controller = undefined;
  };
  const succeed = (result: unknown) => {
    controller = undefined;
    has = true;
    if (data) data[key!] = result;
    withServerRender(render, () =>
      batch(() => {
        setValue(() => result);
        setError(() => undefined);
        setState('ready');
        release();
      }),
    );
  };
  const fail = (failure: unknown) => {
    controller = undefined;
    withServerRender(render, () =>
      batch(() => {
        setError(() => failure);
        setState('errored');
        release();
      }),
    );
  };

  const load = (from: unknown) => {
    if (disposed) return;
    drop();
    if (from === false || from === null || from === undefined) {
      batch(() => {
        setError(() => undefined);
        setState(has ? 'ready' : 'unresolved');
        release();
      });
      return;
    }
    const current = request;
    const abort = new AbortController();
    controller = abort;
    batch(() => {
      setError(() => undefined);
      setState(has ? 'refreshing' : 'pending');
    });
    let result: unknown;
    try {
      result = withServerRender(render, () => fetcher(from, { signal: abort.signal }));
    } catch (failure) {
      fail(failure);
      return;
    }
    if (typeof (result as PromiseLike<unknown> | undefined)?.then !== 'function') {
      succeed(result);
      return;
    }
    pending?.add(result as PromiseLike<unknown>);
    (result as PromiseLike<unknown>).then(
      (done) => current === request && succeed(done),
      (failure) => current === request && fail(failure),
    );
  };

  renderEffect(() => {
    const from = source ? source() : true;
    if (skip) skip = false;
    else untrack(() => load(from));
  });
  onCleanup(() => {
    disposed = true;
    drop();
    const now = untrack(state);
    if (now === 'pending' || now === 'refreshing') setState(has ? 'ready' : 'unresolved');
    release();
  });

  const read = (() => {
    const now = state();
    if (now === 'errored') throw error();
    if (now === 'pending') {
      const boundary = useContext(BoundaryContext);
      if (boundary) holdBack(boundary);
    }
    return value();
  }) as Resource<unknown>;
  Object.defineProperties(read, {
    state: { get: state },
    loading: { get: () => state() === 'pending' || state() === 'refreshing' },
    error: { get: error },
  });

  return [
    read,
    {
      refetch: () => untrack(() => load(source ? source() : true)),
      mutate(next: unknown) {
        if (disposed) return;
        drop();
        succeed(next);
      },
    },
  ];
}
