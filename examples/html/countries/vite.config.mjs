import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 2747 },
  test: { environment: 'happy-dom' },
});
