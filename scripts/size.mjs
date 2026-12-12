#!/usr/bin/env node
// Size gate: each public entry, bundled on its own, minified and gzipped.
//
//   npm run build && npm run size
//
// Exits 1 when an entry is above its budget (1 KB = 1024 bytes). Every entry
// bundles all it imports, so the store's size includes the reactive engine it
// shares with the main entry; its cost on top of the main entry is also
// printed, as information only.
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

const entries = [
  { name: '@brishstack/js', file: 'dist/index.js', budget: 5 * 1024 },
  { name: '@brishstack/js/store', file: 'dist/store/index.js', budget: 2.5 * 1024 },
];

async function measure(input) {
  const result = await build({
    ...input,
    absWorkingDir: root,
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    metafile: true,
    logLevel: 'warning',
  });
  const [output] = Object.values(result.metafile.outputs);
  return { bytes: gzipSync(result.outputFiles[0].contents).length, inputs: output.inputs };
}

let failed = false;
const sizes = [];
for (const { name, file, budget } of entries) {
  const { bytes, inputs } = await measure({ entryPoints: [file] });
  sizes.push(bytes);
  const over = bytes - budget;
  console.log(`${name} (${file}): ${bytes} B min+gzip, budget ${budget} B: ${over > 0 ? `FAIL, ${over} B over` : 'PASS'}`);
  if (over > 0) {
    failed = true;
    console.log('  minified (not gzipped) bytes per module:');
    for (const [module, { bytesInOutput }] of Object.entries(inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)) {
      if (bytesInOutput > 0) console.log(`  ${String(bytesInOutput).padStart(6)}  ${module}`);
    }
  }
}

const contents = entries.map(({ file }) => `export * from './${file}';`).join('\n');
const both = await measure({ stdin: { contents, resolveDir: root } });
console.log(`store on top of the main entry: ${both.bytes - sizes[0]} B (both together: ${both.bytes} B)`);

if (failed) process.exitCode = 1;
