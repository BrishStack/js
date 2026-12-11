#!/usr/bin/env node
// Build the library with one reactive engine into its own directory, for the
// engine comparison benchmark: `node scripts/select-engine.mjs linked` writes
// dist-linked/. `src/reactive/graph.ts` is rewritten to re-export the chosen
// engine for the duration of the build and always restored afterwards.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const graphPath = `${root}src/reactive/graph.ts`;
const engine = process.argv[2];

if (!engine || !/^[a-z]+$/.test(engine) || !existsSync(`${root}src/reactive/engines/${engine}.ts`)) {
  console.error('usage: node scripts/select-engine.mjs <engine>  (an engine file in src/reactive/engines/)');
  process.exit(2);
}

const original = readFileSync(graphPath, 'utf8');
const selected = original.replace(/from '\.\/engines\/[a-z]+\.js';/, `from './engines/${engine}.js';`);
if (!selected.includes(`./engines/${engine}.js`)) {
  console.error(`select-engine: could not find the engine re-export in ${graphPath}`);
  process.exit(1);
}

const outDir = `dist-${engine}`;
rmSync(`${root}${outDir}`, { recursive: true, force: true });
writeFileSync(graphPath, selected);
try {
  execFileSync(`${root}node_modules/.bin/tsc`, ['-p', 'tsconfig.build.json', '--outDir', outDir], {
    cwd: root,
    stdio: 'inherit',
  });
} finally {
  writeFileSync(graphPath, original);
}
console.log(`select-engine: built ${engine} into ${outDir}/`);
