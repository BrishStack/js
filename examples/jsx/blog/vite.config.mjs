import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // The plugin compiles for the server in a server build (`vite build --ssr`), and for the browser otherwise.
  plugins: [brishstack()],
  // A Node test is a server build: it renders to a string.
  test: { environment: 'node' },
});
