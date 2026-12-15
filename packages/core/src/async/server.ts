/**
 * Set by a server renderer while it renders, and by hydration while it runs.
 * `pending`: the work that must finish before the page is complete. A resource adds its request
 * here, so that an async render can wait for it.
 * `data`: the values of resources with a `key`. On the server a resource writes its value here, to
 * be sent with the page; while the browser hydrates, a resource with a value here starts from it.
 */
export const serverRender: {
  pending: Set<PromiseLike<unknown>> | null;
  data: Record<string, unknown> | null;
} = { pending: null, data: null };
