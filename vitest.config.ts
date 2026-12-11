import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

// BS_ENGINE=array|linked runs the whole suite against one reactive engine by
// resolving src/reactive/graph.ts to that engine's module.
const ENGINES = ['array', 'linked'];
const engine = process.env.BS_ENGINE ?? 'array';
if (!ENGINES.includes(engine)) throw new Error(`BS_ENGINE must be one of ${ENGINES.join(', ')}; got "${engine}"`);

const graphPath = fileURLToPath(new URL('./src/reactive/graph.ts', import.meta.url));
const enginePath = fileURLToPath(new URL(`./src/reactive/engines/${engine}.ts`, import.meta.url));

const engineAlias: Plugin = {
  name: 'brishstack-engine-alias',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!source.endsWith('graph.js') && !source.endsWith('graph.ts')) return null;
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    return resolved?.id === graphPath ? enginePath : null;
  },
};

export default defineConfig({
  plugins: [engineAlias],
  test: {
    include: ['test/**/*.test.ts'],
    // Transformed modules embed the resolved engine, so each engine gets its own module cache.
    fsModuleCachePath: `node_modules/.vitest-cache/${engine}`,
  },
});
