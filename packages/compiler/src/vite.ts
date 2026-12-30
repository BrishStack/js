// The Vite plugin, which is a Rollup plugin too.
import { SERVER_CONDITION, transform } from './transform.js';
import type { PluginOptions } from './plugin.js';

interface Config {
  server?: { port?: number };
  ssr?: { target?: string; noExternal?: unknown; resolve?: { conditions?: string[] } };
}

export interface BrishstackPlugin {
  name: string;
  enforce: 'pre';
  config(user?: Config): Config;
  transform(code: string, id: string, options?: { ssr?: boolean }): { code: string; map: never } | null;
}

export default function brishstack(options: PluginOptions = {}): BrishstackPlugin {
  // Vite strips types itself; plain Rollup cannot read them.
  let vite = false;
  return {
    name: 'brishstack',
    // Before anything else turns the JSX into calls of another kind.
    enforce: 'pre',
    config(user) {
      vite = true;
      // A default only: a port the user chose (in the config or with --port) wins.
      const config: Config = user?.server?.port === undefined ? { server: { port: 2747 } } : {};
      // On a server, the files of `ui` that make HTML. Node reads no conditions of ours, so Vite must take them in.
      // Naming one condition puts Vite's own list aside.
      const own = ['module', ...(user?.ssr?.target === 'webworker' ? ['browser'] : ['node']), 'development|production'];
      config.ssr = { resolve: { conditions: [SERVER_CONDITION, ...(user?.ssr?.resolve?.conditions ? [] : own)] } };
      if (user?.ssr?.noExternal !== true) config.ssr.noExternal = ['@brishstack/ui'];
      return config;
    },
    // A server build (Vite's `ssr`) writes HTML, unless the options say which to make.
    transform(code, id, build) {
      const filename = id.split('?')[0]!;
      if (!/\.[jt]sx$/.test(filename)) return null;
      const generate = options.generate ?? (build?.ssr ? 'server' : 'dom');
      const result = transform(code, { ...options, generate, filename, stripTypes: !vite });
      return result as { code: string; map: never };
    },
  };
}
