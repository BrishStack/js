import '@brishstack/signals';
import { createContext as createEngineContext } from '@brishstack/signals';
import type { Context } from './types.js';

export { batch, effect, memo, renderEffect, signal, untrack } from '@brishstack/signals';
export type { SignalOptions } from '@brishstack/signals';
export { catchError, createRoot, getOwner, onCleanup, runWithOwner, useContext } from '@brishstack/signals';
export { onMount } from './mount.js';
export { createSelector, createUniqueId, on, watch } from '@brishstack/signals';
export type { DepValues } from '@brishstack/signals';
export { indexArray, mapArray } from '@brishstack/signals';
export { createComponent } from './component.js';
export { children, mergeProps, splitProps } from './props.js';
export type { MergeProps, SplitResult } from './props.js';
export type { Accessor, Owner, Setter, Signal } from '@brishstack/signals';
/** The engine's `createContext`, typed so that JSX accepts `Provider`. */
export const createContext = createEngineContext as <T>(defaultValue: T) => Context<T>;
export { For, Index } from './flow/for.js';
export { Show } from './flow/show.js';
export type { BranchChildren } from './flow/show.js';
export { Match, Switch } from './flow/switch.js';
export type { Component, Context, RenderNodes, Renderable } from './types.js';
