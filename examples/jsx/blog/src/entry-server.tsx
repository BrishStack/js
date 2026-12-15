import { renderToStringAsync } from '@brishstack/web/server';
import { App } from './app.js';

/** The page's content, once its data has loaded, with the data the browser starts from. */
export const render = (): Promise<string> => renderToStringAsync(() => <App />);
// The server's API answers with the same data.
export { loadPosts } from './api.js';
