import './dev.js';

export type { JSX } from './web/types.js';

/**
 * JSX must be compiled by `@brishstack/compiler`. A tool that compiles it for another library
 * instead (`"jsx": "react-jsx"`) ends up here, and fails loudly rather than rendering once.
 */
function uncompiled(): never {
  throw new Error(
    '@brishstack/js: JSX was not compiled: add @brishstack/compiler to the build and set "jsx": "preserve".',
  );
}

export const jsx: (type: unknown, props: unknown, key?: unknown) => never = uncompiled;
export const jsxs: typeof jsx = uncompiled;
export const Fragment: (props: unknown) => never = uncompiled;
