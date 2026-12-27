/**
 * Per-render async SSR state captured by a resource when it is created, so async resolutions and
 * dependent/chained resources always register into their originating render's `pending` set and
 * `data` map instead of whichever render (if any) currently sits on `serverRender`.
 */
export interface ServerRender {
  pending: Set<PromiseLike<unknown>> | null;
  data: Record<string, unknown> | null;
}

/**
 * Set by a server renderer while it renders, and by hydration while it runs.
 * `pending`: the work that must finish before the page is complete. A resource adds its request
 * here, so that an async render can wait for it.
 * `data`: the values of resources with a `key`. On the server a resource writes its value here, to
 * be sent with the page; while the browser hydrates, a resource with a value here starts from it.
 */
export const serverRender: ServerRender = { pending: null, data: null };

/** Snapshot the active server render's `{ pending, data }` bag, or `null` outside SSR/hydration. */
export function captureServerRender(): ServerRender | null {
  const { pending, data } = serverRender;
  return pending === null && data === null ? null : { pending, data };
}

/**
 * Run `fn` with an async server render's captured `{ pending, data }` active on `serverRender`,
 * restoring the previous bindings afterwards. Only binds when `captured.pending` is non-null so
 * browser fetches after hydration never re-expose stale hydration data.
 */
export function withServerRender<T>(captured: ServerRender | null, fn: () => T): T {
  if (!captured?.pending) return fn();
  const prevPending = serverRender.pending;
  const prevData = serverRender.data;
  serverRender.pending = captured.pending;
  serverRender.data = captured.data;
  try {
    return fn();
  } finally {
    serverRender.pending = prevPending;
    serverRender.data = prevData;
  }
}
