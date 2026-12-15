/**
 * Set by `@brishstack/web/server` while it renders, and null otherwise: there the `html` tag,
 * `Dynamic` and `Portal` build markup instead of nodes. A browser bundle carries only these checks.
 */
export const ssr: {
  html: ((strings: TemplateStringsArray, values: unknown[]) => unknown) | null;
  element: ((tag: string, props: Record<string, unknown>) => unknown) | null;
} = { html: null, element: null };
