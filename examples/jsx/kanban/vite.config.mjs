import brishstack from '@brishstack/compiler/vite';
import { brishstackCss } from '@brishstack/css/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [brishstackCss(), brishstack()],
  test: { environment: 'happy-dom' },
});
