// The esbuild plugin; Bun's plugins have the same shape.
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { transform } from './transform.js';
import type { PluginOptions } from './plugin.js';

interface Build {
  onLoad(
    options: { filter: RegExp; namespace?: string },
    load: (args: { path: string }) => Promise<{ contents: string; loader: 'ts' | 'js'; resolveDir?: string }>,
  ): void;
}

export default function brishstack(options: PluginOptions = {}): { name: string; setup(build: Build): void } {
  return {
    name: 'brishstack',
    setup(build) {
      // Files only: another plugin's virtual modules are not on disk.
      build.onLoad({ filter: /\.[jt]sx$/, namespace: 'file' }, async ({ path }) => {
        const source = await readFile(path, 'utf8');
        const { code } = transform(source, { ...options, filename: path, sourceMap: 'inline' });
        return { contents: code, loader: path.endsWith('.tsx') ? 'ts' : 'js', resolveDir: dirname(path) };
      });
    },
  };
}
