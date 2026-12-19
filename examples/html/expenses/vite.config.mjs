import { brishstackCss } from '@brishstack/css/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [brishstackCss()],
  test: { environment: 'happy-dom' },
});
