// The Vite plugin, which is a Rollup plugin too.
import { transform } from './transform.js';
import type { PluginOptions } from './plugin.js';

export interface BrishstackPlugin {
  name: string;
  enforce: 'pre';
  config(): void;
  transform(code: string, id: string): { code: string; map: never } | null;
}

export default function brishstack(options: PluginOptions = {}): BrishstackPlugin {
  // Vite strips types itself; plain Rollup cannot read them.
  let vite = false;
  return {
    name: 'brishstack',
    // Before anything else turns the JSX into calls of another kind.
    enforce: 'pre',
    config() {
      vite = true;
    },
    transform(code, id) {
      const filename = id.split('?')[0]!;
      if (!/\.[jt]sx$/.test(filename)) return null;
      const result = transform(code, { ...options, filename, stripTypes: !vite });
      return result as { code: string; map: never };
    },
  };
}
