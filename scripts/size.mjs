#!/usr/bin/env node
// Size gate on min+gzip bytes (1 KB = 1024 bytes).
//
//   npm run build && npm run size
//
// Three limits are enforced, and the process exits 1 above any:
//   - core+DOM: every export of the main entry (dist/index.js) and, once it exists,
//     of the DOM entry (dist/web/index.js), bundled together so shared code counts once;
//   - the store's marginal size: a bundle of core+DOM and dist/store/index.js minus
//     core+DOM alone, so the shared reactive engine counts once;
//   - the html entry's marginal size, measured the same way (dist/html/index.js on top of core+DOM).
//
// Environment:
//   SIZE_MAX_CORE_DOM  limit for core+DOM, in bytes (default 10240).
//   SIZE_MAX_STORE     limit for the store on top of core+DOM, in bytes (default 3072).
//   SIZE_MAX_HTML      limit for the html entry on top of core+DOM, in bytes (default 3072).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const MAIN = 'dist/index.js';
const WEB = 'dist/web/index.js';
const STORE = 'dist/store/index.js';
const HTML = 'dist/html/index.js';

function limit(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!(value > 0)) throw new Error(`${name} must be a positive number, got "${process.env[name]}"`);
  return value;
}

/** Bundle, minify and gzip `export * from` each entry; returns the bytes and the metafile inputs. */
async function measure(entries) {
  for (const entry of entries) {
    if (!existsSync(join(root, entry))) throw new Error(`${entry} not found: run npm run build first`);
  }
  const contents = entries.map((entry) => `export * from './${entry}';`).join('\n');
  const result = await build({
    stdin: { contents, resolveDir: root },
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

const maxCoreDom = limit('SIZE_MAX_CORE_DOM', 10 * 1024);
const maxStore = limit('SIZE_MAX_STORE', 3 * 1024);
const maxHtml = limit('SIZE_MAX_HTML', 3 * 1024);

// The DOM entry is optional until it is built.
const coreDomEntries = existsSync(join(root, WEB)) ? [MAIN, WEB] : [MAIN];
const coreDom = await measure(coreDomEntries);
const withStore = await measure([...coreDomEntries, STORE]);
const marginal = withStore.bytes - coreDom.bytes;
const withHtml = await measure([...coreDomEntries, HTML]);
const htmlMarginal = withHtml.bytes - coreDom.bytes;

console.log('min+gzip bytes');
console.log(`core+DOM (${coreDomEntries.join(' + ')}): ${coreDom.bytes} B`);
if (coreDomEntries.length === 1) console.log(`  (${WEB} not built: core only)`);
console.log(`store (${STORE}): ${marginal} B on top of core+DOM`);
console.log(`html (${HTML}): ${htmlMarginal} B on top of core+DOM`);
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

gate('core+DOM', coreDom.bytes, maxCoreDom, coreDom.inputs);
gate(
  'store on top of core+DOM',
  marginal,
  maxStore,
  Object.fromEntries(Object.entries(withStore.inputs).filter(([module]) => !(module in coreDom.inputs))),
);
gate(
  'html on top of core+DOM',
  htmlMarginal,
  maxHtml,
  Object.fromEntries(Object.entries(withHtml.inputs).filter(([module]) => !(module in coreDom.inputs))),
);
