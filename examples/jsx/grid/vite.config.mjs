import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the built files work from any folder.
  base: './',
  server: { port: 2747 },
  plugins: [brishstack()],
  test: { environment: 'happy-dom' },
});
