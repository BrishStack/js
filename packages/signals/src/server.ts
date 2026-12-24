/**
 * Set while a renderer renders on a server: effects and `onMount` do not run there (nothing is on
 * a page to act on), while memos and render effects do. Set and cleared by the renderer around each
 * synchronous part of a render, so other code in the same process is not affected.
 *
 * It gets what each new memo computes, and gives what the memo runs instead: the renderer needs to
 * know what is made in which memo, to put it in the browser's order.
 */
export let serverRendering: (<T>(compute: () => T) => () => T) | null = null;

export function setServerRendering(memos: typeof serverRendering): void {
  serverRendering = memos;
}
