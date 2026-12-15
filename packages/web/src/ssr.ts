/**
 * Set by `@brishstack/web/server` while it renders, and null otherwise: there the `html` tag,
 * `Dynamic` and `Portal` build markup instead of nodes. A browser bundle carries only these checks.
 * `claim` is set by `hydrate` while it runs: a template takes the server's element from it, if it
 * has one, instead of a clone.
 */
export const ssr: {
  html: ((strings: TemplateStringsArray, values: unknown[]) => unknown) | null;
  element: ((tag: string, props: Record<string, unknown>) => unknown) | null;
  claim: ((template: Node) => Node | undefined) | null;
} = { html: null, element: null, claim: null };
