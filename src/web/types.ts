/**
 * What `insert` and components can render: a DOM node, text (strings and numbers render as
 * text, never as markup), nothing (`null`, `undefined`, booleans), an array of these, or an
 * accessor (any function called with no arguments) returning one of these, kept live.
 */
export type Renderable =
  | Node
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
