import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 2747 },
  plugins: [brishstack()],
  test: { environment: 'happy-dom' },
});
