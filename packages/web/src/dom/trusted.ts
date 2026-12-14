/** The subset of a Trusted Types policy this module uses. */
interface Policy {
  createHTML(html: string): string;
}

// undefined: not looked up yet; null: the platform has no Trusted Types.
let policy: Policy | null | undefined;

/**
 * Markup for an `innerHTML` write, passed through a Trusted Types policy named `bs` where the
 * platform supports them (so pages with `require-trusted-types-for 'script'` can allow it by name).
 * Only templates written by the compiler or by the `html` tag go through here, never user text.
 * The policy is created on first use, never at import time.
 */
export function trustedHTML(html: string): string {
  if (policy === undefined) {
    const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: Policy): Policy } }).trustedTypes;
    policy = types ? types.createPolicy('bs', { createHTML: (s) => s }) : null;
  }
  return policy === null ? html : policy.createHTML(html);
}
