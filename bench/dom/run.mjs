#!/usr/bin/env node
// DOM benchmark against SolidJS, in headless Chromium (Playwright).
//
//   npm run build && npm run bench:dom
//
// Three row apps render the same js-framework-benchmark table (see apps/*.mjs):
//   solid  SolidJS 2 (@solidjs/web) written as its compiler emits JSX;
//   html   ours with `html` templates, `For` and `live` (gated);
//   web    ours through the raw `/web` helpers, written by hand (informational);
//   jsx    ours as JSX compiled by @brishstack/compiler (gated).
//
// First each app runs a fixed sequence of operations in a fresh page and its markup after every
// step must equal Solid's (and must not change after a macrotask: nothing is left for later).
// Then every (round, scenario, app) gets a fresh page; the apps take turns in a rotating order.
// A sample is: setup (not timed), forced layout, a macrotask, a full GC, then the timed operation,
// which ends with a forced layout (the same for every app). Each app is bundled and minified by
// esbuild (Solid's production builds); the page is cross-origin isolated, so performance.now() is
// precise to a few microseconds. The time reported is the median of all samples of all rounds.
//
// The speed gate: the process exits 1 unless, for `html`, the geometric mean of (our time / Solid
// time) over the scenarios is at most BENCH_DOM_MAX_MEAN and every ratio is at most
// BENCH_DOM_MAX_SCENARIO.
//
// Environment:
//   BENCH_DOM_MAX_MEAN      gate on the geometric mean (default 1.10).
//   BENCH_DOM_MAX_SCENARIO  gate on each scenario (default 1.35).
//   BENCH_DOM_ROUNDS        rounds, each in fresh pages (default 3).
//   BENCH_DOM_SAMPLES       timed samples per scenario per round (default 15).
//   BENCH_DOM_WARMUP        untimed runs before them (default 5).
//   BENCH_DOM_SCENARIOS     comma-separated scenario ids to run (default: all).
//   BENCH_DOM_LAYOUT        0 to leave layout out of the timed operation (default 1: forced).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import brishstack from '../../packages/compiler/dist/esbuild.js';
import { chromium } from 'playwright';
import { scenarios } from './rows.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../..', import.meta.url));
const APPS = ['solid', 'html', 'web', 'jsx'];
// Ours as users write it: without a build (`html`) and compiled (`jsx`).
const GATED = ['html', 'jsx'];

function limit(name, fallback, integer = false) {
  const value = Number(process.env[name] ?? fallback);
  if (!(value > 0) || (integer && !Number.isInteger(value))) {
    throw new Error(`${name} must be a positive ${integer ? 'whole ' : ''}number, got "${process.env[name]}"`);
  }
  return value;
}

function median(values) {
  const sorted = [...values].sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const version = (pkg) => JSON.parse(readFileSync(`${root}node_modules/${pkg}/package.json`, 'utf8')).version;

/** Bundle each app with the page code; returns name -> { code, inputs }. */
async function bundle() {
  for (const entry of [
    'packages/core/dist/index.js',
    'packages/web/dist/index.js',
    'packages/web/dist/html/index.js',
  ]) {
    if (!existsSync(root + entry)) throw new Error(`${entry} not found: run npm run build first`);
  }
  const out = {};
  for (const name of APPS) {
    const result = await build({
      stdin: {
        contents: `import * as app from './apps/${name}.${name === 'jsx' ? 'jsx' : 'mjs'}';\nimport { start } from './rows.mjs';\nstart(app);\n`,
        resolveDir: here,
        loader: 'js',
      },
      absWorkingDir: root,
      bundle: true,
      minify: true,
      format: 'esm',
      platform: 'browser',
      plugins: [brishstack()],
      target: 'es2022',
      write: false,
      metafile: true,
      logLevel: 'warning',
    });
    const inputs = Object.keys(result.metafile.inputs);
    out[name] = { code: result.outputFiles[0].text, inputs };
  }
  // Each bundle holds its own library only, and Solid's production build.
  const solidInputs = out.solid.inputs;
  if (!solidInputs.some((f) => f.includes('@solidjs/signals/dist/prod/'))) {
    throw new Error(`the solid bundle does not use @solidjs/signals' production build:\n${solidInputs.join('\n')}`);
  }
  if (solidInputs.some((f) => f.startsWith('packages/')) || out.html.inputs.some((f) => f.includes('solid'))) {
    throw new Error('a bundle holds code of the other library');
  }
  return out;
}

/** Serve the page and the bundles, cross-origin isolated (precise timers). */
function serve(bundles) {
  const headers = {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cache-Control': 'no-store',
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname.slice(1).replace(/\.js$/, '');
    if (url.pathname === '/' && APPS.includes(url.searchParams.get('app'))) {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><html><head><meta charset="utf-8"><title>bench</title></head><body><script type="module" src="/${url.searchParams.get('app')}.js"></script></body></html>`,
      );
    } else if (url.pathname.endsWith('.js') && APPS.includes(name)) {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(bundles[name].code);
    } else {
      res.writeHead(404, headers);
      res.end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function openApp(browser, base, name) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') errors.push(new Error(`console: ${msg.text()}`));
  });
  await page.goto(`${base}/?app=${name}`);
  await page.waitForFunction(() => window.bench !== undefined, null, { timeout: 10000 });
  return { page, context, errors };
}

function firstDifference(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `at ${i}: "${a.slice(Math.max(0, i - 60), i + 60)}" vs "${b.slice(Math.max(0, i - 60), i + 60)}"`;
}

async function verify(browser, base) {
  const results = {};
  for (const name of APPS) {
    const { context, page, errors } = await openApp(browser, base, name);
    results[name] = await page.evaluate(() => window.bench.verify());
    await context.close();
    if (errors.length) throw errors[0];
    if (!results[name].crossOriginIsolated) throw new Error('the page is not cross-origin isolated');
  }
  const expected = results.solid.snapshots;
  for (const name of APPS) {
    const got = results[name].snapshots;
    for (let k = 0; k < expected.length; k++) {
      if (!got[k].settled) throw new Error(`${name}: the markup changed after "${got[k].label}" had returned`);
      if (got[k].html !== expected[k].html) {
        throw new Error(
          `${name} and solid render different markup after "${got[k].label}" ${firstDifference(got[k].html, expected[k].html)}`,
        );
      }
    }
  }
  return expected.length;
}

function format(ms) {
  return ms >= 10 ? `${ms.toFixed(1)} ms` : `${ms.toFixed(2)} ms`;
}

async function main() {
  const maxMean = limit('BENCH_DOM_MAX_MEAN', 1.1);
  const maxScenario = limit('BENCH_DOM_MAX_SCENARIO', 1.35);
  const rounds = limit('BENCH_DOM_ROUNDS', 3, true);
  const samples = limit('BENCH_DOM_SAMPLES', 15, true);
  const warmup = limit('BENCH_DOM_WARMUP', 5, true);
  const ids = Object.keys(scenarios);
  const wanted = process.env.BENCH_DOM_SCENARIOS?.split(',').map((s) => s.trim());
  const unknown = wanted?.filter((id) => !ids.includes(id)) ?? [];
  if (unknown.length) throw new Error(`BENCH_DOM_SCENARIOS: unknown scenario "${unknown.join('", "')}"`);
  const selected = wanted ? ids.filter((id) => wanted.includes(id)) : ids;
  const forceLayout = process.env.BENCH_DOM_LAYOUT !== '0';

  const bundles = await bundle();
  const server = await serve(bundles);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, args: ['--js-flags=--expose-gc'] });
  try {
    console.log(
      `chromium ${browser.version()} (headless), node ${process.version}, ${os.cpus()[0]?.model ?? 'unknown cpu'}, ${os.platform()} ${os.arch()}`,
    );
    console.log(
      `solid-js ${version('solid-js')}, @solidjs/web ${version('@solidjs/web')}; bundles (min): ${APPS.map((n) => `${n} ${(bundles[n].code.length / 1024).toFixed(1)} KB`).join(', ')}`,
    );
    const steps = await verify(browser, base);
    console.log(`markup: html, web and jsx equal solid after each of ${steps} steps`);
    console.log(
      `rounds ${rounds}, ${warmup} warm-up + ${samples} samples per round; ${forceLayout ? 'forced layout in' : 'no layout in'} every timed operation; median of all samples`,
    );
    console.log('ratio = ours / solid (lower is faster)\n');

    const times = new Map(selected.map((id) => [id, new Map(APPS.map((a) => [a, []]))]));
    for (let r = 0; r < rounds; r++) {
      for (const id of selected) {
        for (let k = 0; k < APPS.length; k++) {
          const name = APPS[(k + r) % APPS.length];
          const { context, page, errors } = await openApp(browser, base, name);
          const got = await page.evaluate(
            ([id, w, s, l]) => window.bench.measure(id, w, s, l),
            [id, warmup, samples, forceLayout],
          );
          await context.close();
          if (errors.length) throw errors[0];
          times
            .get(id)
            .get(name)
            .push(...got);
        }
      }
      process.stderr.write(`  round ${r + 1}/${rounds} done\n`);
    }

    const ours = APPS.filter((a) => a !== 'solid');
    const result = new Map(selected.map((id) => [id, new Map(APPS.map((a) => [a, median(times.get(id).get(a))]))]));
    const ratio = (id, a) => result.get(id).get(a) / result.get(id).get('solid');
    const header = ['scenario', ...APPS, ...ours.map((a) => `${a}/solid`)];
    const rows = selected.map((id) => [
      scenarios[id].name,
      ...APPS.map((a) => format(result.get(id).get(a))),
      ...ours.map((a) => ratio(id, a).toFixed(2)),
    ]);
    const geo = ours.map((a) =>
      Math.exp(selected.reduce((sum, id) => sum + Math.log(ratio(id, a)), 0) / selected.length),
    );
    rows.push(['geometric mean', ...APPS.map(() => ''), ...geo.map((g) => g.toFixed(2))]);
    const widths = header.map((h, c) => Math.max(h.length, ...rows.map((row) => row[c].length)));
    const line = (cells) =>
      `| ${cells.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join(' | ')} |`;
    console.log(line(header));
    console.log(`|${widths.map((w, c) => (c === 0 ? '-'.repeat(w + 2) : `${'-'.repeat(w + 1)}:`)).join('|')}|`);
    for (const row of rows) console.log(line(row));
    console.log('');

    ours.forEach((a, k) => {
      const worst = Math.max(...selected.map((id) => ratio(id, a)));
      const gated = GATED.includes(a);
      const pass = geo[k] <= maxMean && worst <= maxScenario;
      if (gated && !pass) process.exitCode = 1;
      console.log(
        `${a}: geometric mean ${geo[k].toFixed(2)}, worst scenario ${worst.toFixed(2)}` +
          (gated
            ? ` (gates <= ${maxMean.toFixed(2)} and <= ${maxScenario.toFixed(2)}): ${pass ? 'PASS' : 'FAIL'}`
            : ' (informational, not gated)'),
      );
    });
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
