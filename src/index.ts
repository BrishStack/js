import './dev.js';
// The DOM element types, while the DOM renderer is part of this package.
import './web/jsx.js';
import { createContext as createEngineContext } from './reactive/owner.js';
import type { Context } from './types.js';

export { batch, effect, memo, renderEffect, signal, untrack } from './reactive/signal.js';
export type { SignalOptions } from './reactive/signal.js';
export {
  catchError,
  createRoot,
  getOwner,
  onCleanup,
  onMount,
  runWithOwner,
  useContext,
} from './reactive/owner.js';
export { createSelector, createUniqueId, on, watch } from './reactive/utils.js';
export type { DepValues } from './reactive/utils.js';
export { indexArray, mapArray } from './reactive/arrays.js';
export { children, mergeProps, splitProps } from './reactive/props.js';
export type { MergeProps, SplitResult } from './reactive/props.js';
export type { Accessor, Owner, Setter, Signal } from './reactive/types.js';
/** The engine's `createContext`, typed so that JSX accepts `Provider`. */
export const createContext = createEngineContext as <T>(defaultValue: T) => Context<T>;
export { render } from './web/render.js';
export { Dynamic } from './components/dynamic.js';
export { For, Index } from './components/for.js';
export { Portal } from './components/portal.js';
export { Show } from './components/show.js';
export type { BranchChildren } from './components/show.js';
export { Match, Switch } from './components/switch.js';
export type { Component, Context, RenderNodes, Renderable } from './types.js';
