/**
 * Set by a server renderer while it renders: the work that must finish before the page is complete.
 * A resource adds its request here, so that an async render can wait for it.
 */
export const serverRender: { pending: Set<PromiseLike<unknown>> | null } = { pending: null };
