// The host globals the renderer-neutral packages use beyond ES2022. Their builds have no DOM
// types, so that `document` or `window` in them fails to compile.
declare var console: { warn(...data: unknown[]): void };

// In every browser and in Node, but not in ES2022's types: a project gets them from its DOM or Node types.
interface AbortSignal {
  readonly aborted: boolean;
}
interface AbortController {
  readonly signal: AbortSignal;
  abort(): void;
}
declare var AbortController: { new (): AbortController };
