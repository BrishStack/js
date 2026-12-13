import type { Accessor } from '../reactive/types.js';

/**
 * Props for a component called from an `html` template: each accessor of `reactive` becomes a getter
 * that calls it, so the component reads the value live (`Show(live({ when: user }, { children }))`);
 * `rest` is copied as it is, getters included. Which props are live is said by where they are put,
 * never guessed from their names.
 */
// biome-ignore lint/complexity/noBannedTypes: `{}` is "no other props", as in the component types.
export function live<L extends Record<string, Accessor<unknown>>, R extends object = {}>(
  reactive: L,
  rest?: R,
): { readonly [K in keyof L]: ReturnType<L[K]> } & R {
  const props = Object.defineProperties({}, Object.getOwnPropertyDescriptors(rest ?? {}));
  for (const key of Object.keys(reactive)) {
    Object.defineProperty(props, key, { get: reactive[key]!, enumerable: true, configurable: true });
  }
  return props as { readonly [K in keyof L]: ReturnType<L[K]> } & R;
}
