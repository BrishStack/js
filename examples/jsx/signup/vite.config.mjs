import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import brishstack from '@brishstack/compiler/vite';
import { scanText } from '@brishstack/css';
import { brishstackCss } from '@brishstack/css/vite';
import { defineConfig } from 'vite';

function collectCandidates(dir, out = new Set()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectCandidates(full, out);
    else if (/\.(?:html|tsx?|jsx?)$/.test(entry.name)) {
      for (const token of scanText(readFileSync(full, 'utf8'))) out.add(token);
    }
  }
  return out;
}

const candidates = new Set([
  ...scanText(readFileSync(join(import.meta.dirname, 'index.html'), 'utf8')),
  ...collectCandidates(join(import.meta.dirname, 'src')),
]);

export default defineConfig({
  base: './',
  plugins: [brishstackCss({ candidates }), brishstack()],
  test: { environment: 'happy-dom' },
});
