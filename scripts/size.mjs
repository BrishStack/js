#!/usr/bin/env node
// Size gate on min+gzip bytes (1 KB = 1024 bytes).
//
//   npm run build && npm run size
//
// Each public entry is bundled on its own. Two limits are enforced, and the
// process exits 1 above either:
//   - the main entry, @brishstack/js;
//   - what @brishstack/js/store adds on top of it: a bundle of both entries
//     minus the main entry alone, so the shared reactive engine counts once.
// The design spec allows 10 KB for reactivity, DOM helpers and control flow
// together, not counting the store; the headroom the main entry leaves under it
// is printed for information.
//
// Environment:
//   SIZE_MAX_MAIN   limit for the main entry, in bytes (default 6144).
//   SIZE_MAX_STORE  limit for the store on top of it, in bytes (default 3072).
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const MAIN = 'dist/index.js';
const STORE = 'dist/store/index.js';
const SPEC_TOTAL = 10 * 1024;

function limit(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!(value > 0)) throw new Error(`${name} must be a positive number, got "${process.env[name]}"`);
  return value;
}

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

const maxMain = limit('SIZE_MAX_MAIN', 6 * 1024);
const maxStore = limit('SIZE_MAX_STORE', 3 * 1024);

const main = await measure({ entryPoints: [MAIN] });
const store = await measure({ entryPoints: [STORE] });
const contents = `export * from './${MAIN}';\nexport * from './${STORE}';`;
const both = await measure({ stdin: { contents, resolveDir: root } });
const marginal = both.bytes - main.bytes;

console.log('min+gzip bytes');
console.log(`@brishstack/js (${MAIN}): ${main.bytes} B`);
console.log(`@brishstack/js/store (${STORE}): ${store.bytes} B alone, ${marginal} B on top of the main entry`);
console.log('');

function gate(label, bytes, max, inputs) {
  const over = bytes - max;
  console.log(`${label}: ${bytes} B, limit ${max} B: ${over > 0 ? `FAIL, ${over} B over` : 'PASS'}`);
  if (over <= 0) return;
  process.exitCode = 1;
  console.log('  minified (not gzipped) bytes per module:');
  for (const [module, { bytesInOutput }] of Object.entries(inputs).sort(
    (a, b) => b[1].bytesInOutput - a[1].bytesInOutput,
  )) {
    if (bytesInOutput > 0) console.log(`  ${String(bytesInOutput).padStart(6)}  ${module}`);
  }
}

gate('main entry', main.bytes, maxMain, main.inputs);
gate(
  'store on top of the main entry',
  marginal,
  maxStore,
  Object.fromEntries(Object.entries(both.inputs).filter(([module]) => !(module in main.inputs))),
);

console.log('');
console.log(`headroom to the spec's ${SPEC_TOTAL} B total (store not included): ${SPEC_TOTAL - main.bytes} B`);
