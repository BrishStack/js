/**
 * Set by `@brishstack/web/server` while it renders, and absent otherwise: there the `html` tag,
 * `Dynamic` and `Portal` build markup instead of nodes. A browser bundle carries only these checks.
 * `claim` is set by `hydrate` while it runs: a template takes the server's element from it, if it
 * has one, instead of a clone.
 */
export const ssr: {
  html?: ((strings: TemplateStringsArray, values: unknown[]) => unknown) | undefined;
  element?: ((tag: string, props: Record<string, unknown>) => unknown) | undefined;
  claim?: ((template: Node) => Node | undefined) | undefined;
} = {};
