import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

// Relative paths, so the built files work from any folder.
export default defineConfig({ base: './', plugins: [brishstack()] });
