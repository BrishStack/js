// What the examples of these guides leave to the reader, for `bspress check`.
declare const root: HTMLElement;
declare const fetchUser: (id: number) => Promise<{ name: string }>;
declare const fetchUsers: () => Promise<{ name: string }[]>;
declare const actions: () => Record<string, () => void>;
declare const renderPage: () => string;
declare const request: { user: string };

declare module '*/App.jsx' {
  export const App: () => import('@brishstack/js').Renderable;
}
declare module '*/App.js' {
  export const App: () => import('@brishstack/js').Renderable;
}
declare module '*/settings.js' {
  const Settings: import('@brishstack/js').Component;
  export default Settings;
}
/** Its own types come with it, but it is not installed here. */
declare module 'esbuild' {
  export const build: (options: object) => Promise<unknown>;
}
