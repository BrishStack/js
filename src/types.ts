import type { Context as EngineContext } from './reactive/types.js';

/**
 * A renderer adds its node type by augmenting this, as the DOM renderer does with `dom: Node`.
 * Empty here, so that nothing outside a renderer names a platform's types.
 */
// biome-ignore lint/suspicious/noEmptyInterface: an interface so that a renderer can augment it.
export interface RenderNodes {}

/**
 * What `insert` and components can render: a renderer's node, text (strings and numbers render
 * as text, never as markup), nothing (`null`, `undefined`, booleans), an array of these, or an
 * accessor (any function called with no arguments) returning one of these, kept live.
 */
export type Renderable =
  | RenderNodes[keyof RenderNodes]
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly Renderable[]
  // Accessor<Renderable>, written out: a generic alias here would be a circular reference.
  | (() => Renderable);

/** A component: a function from props to what it renders. It runs once; reactive reads stay live in what it returns. */
// biome-ignore lint/complexity/noBannedTypes: `{}` is the conventional "no props" default, as in Solid's Component.
export type Component<P = {}> = (props: P) => Renderable;

export interface Context<T> extends EngineContext<T> {
  /** A component, `<Theme.Provider value={…}>`: its children read `value` through `useContext`. */
  Provider: (props: { value: T; children?: unknown }) => Renderable;
}
