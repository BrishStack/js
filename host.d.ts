// The one host global the renderer-neutral packages use beyond ES2022. Their builds have no DOM
// types, so that `document` or `window` in them fails to compile.
declare var console: { warn(...data: unknown[]): void };
