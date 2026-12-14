import '@brishstack/signals';

import type { Renderable } from './types.js';

export declare namespace JSX {
  type Element = Renderable;

  interface ElementChildrenAttribute {
    // biome-ignore lint/complexity/noBannedTypes: only the name of the property matters to TypeScript.
    children: {};
  }

  /** A renderer adds its elements here. */
  // biome-ignore lint/suspicious/noEmptyInterface: an interface so that a renderer can augment it.
  interface IntrinsicElements {}
}

/**
 * JSX must be compiled by `@brishstack/compiler`. A build without it, where another tool turns
 * JSX into runtime calls, ends up here and fails loudly rather than rendering once.
 */
function uncompiled(): never {
  throw new Error('@brishstack/js: JSX was not compiled: add @brishstack/compiler to the build.');
}

export const jsx: (type: unknown, props: unknown, key?: unknown) => never = uncompiled;
export const jsxs: typeof jsx = uncompiled;
export const Fragment: (props: unknown) => never = uncompiled;
