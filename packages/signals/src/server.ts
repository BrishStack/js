/**
 * True while a renderer renders on a server: effects and `onMount` do not run there (nothing is on
 * a page to act on), while memos and render effects do. Set and cleared by the renderer around each
 * synchronous part of a render, so other code in the same process is not affected.
 */
export let serverRendering = false;

export function setServerRendering(on: boolean): void {
  serverRendering = on;
}
