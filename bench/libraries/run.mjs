// The same two small apps in seven libraries, and by hand: size, start, updates and memory, in headless Chromium.
//
//   npm run build            in the root of the repository, for our own packages
//   npm run bench            here: about 10 minutes, and writes `results/<time>.json` with every sample
//   npm run check            only whether all apps do the same, about 10 seconds
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import solid from '@solidjs/vite-plugin';
import vue from '@vitejs/plugin-vue';
import brishstack from '@brishstack/compiler/vite';
import { chromium } from 'playwright';
import { build } from 'vite';
import { steps } from './page.js';
import { tables } from './report.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROUNDS = Number(process.env.ROUNDS ?? 5);
const WARMUP = 5;
const SAMPLES = 10;
const STARTS = 15;
/** The processor in the measure of the start, slowed down to that of a cheap phone. */
const SLOWER = 4;

const react = (from) => ({ oxc: { jsx: { runtime: 'automatic', importSource: from } } });
/** What each library is built with: its own tool, as that tool sets it up. */
const libraries = {
  'by-hand': { packages: [] },
  brishstack: { packages: ['@brishstack/js', '@brishstack/web'], config: { plugins: [brishstack()] }, end: 'jsx' },
  react: { packages: ['react', 'react-dom'], config: react('react'), end: 'jsx' },
  preact: { packages: ['preact'], config: react('preact'), end: 'jsx' },
  vue: { packages: ['vue'], config: { plugins: [vue()] } },
  svelte: { packages: ['svelte'], config: { plugins: [svelte({ configFile: false })] } },
  solid: { packages: ['solid-js', '@solidjs/web'], config: { plugins: [solid()] }, end: 'jsx' },
  angular: { packages: ['@angular/core'] },
};
const names = Object.keys(libraries);
const versionOf = (name) => JSON.parse(readFileSync(`${here}node_modules/${name}/package.json`, 'utf8')).version;

async function bundle(library, app) {
  if (library === 'angular') {
    const cwd = `${here}apps/angular`;
    await promisify(execFile)(process.execPath, [`${here}node_modules/@angular/cli/bin/ng.js`, 'build', app], { cwd });
    return readFileSync(`${cwd}/dist/${app}/browser/main.js`, 'utf8');
  }
  const { config, end = 'js' } = libraries[library];
  const { output } = await build({
    ...config,
    root: here,
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      target: 'es2022',
      modulePreload: false,
      rolldownOptions: { input: `${here}apps/${library}/${app}.${end}` },
    },
  });
  if (output.length !== 1) throw new Error(`${library}: ${output.length} files, and one was meant`);
  return output[0].code;
}

const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
/** Another order each time, so that no library always comes after the same one. */
const shuffled = (list) => {
  const all = list.slice();
  for (let at = all.length - 1; at > 0; at--) {
    const other = Math.floor(Math.random() * (at + 1));
    [all[at], all[other]] = [all[other], all[at]];
  }
  return all;
};

const code = {};
for (const library of names)
  code[library] = { counter: await bundle(library, 'counter'), table: await bundle(library, 'table') };

const server = createServer(({ url }, response) => {
  const [, library, app] = /^\/([\w-]+)\/(counter|table)\.js$/.exec(url) ?? [];
  const script = url === '/page.js' ? readFileSync(`${here}page.js`) : code[library]?.[app];
  response.writeHead(200, {
    // With these two, the clock of the page is exact.
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cache-Control': 'no-store',
    'Content-Type': script ? 'text/javascript' : 'text/html; charset=utf-8',
  });
  response.end(script ?? '<!doctype html><title>compare</title><link rel="icon" href="data:,"><div id="app"></div>');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] });

/** Runs `work` in a new page of its own, with the table of a library in it when it is named. */
async function inPage(library, work) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const wrong = [];
  page.on('pageerror', (error) => wrong.push(error));
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && wrong.push(message.text()));
  await page.goto(home);
  if (library) {
    await page.addScriptTag({ type: 'module', url: `/${library}/table.js` });
    await page.waitForFunction(() => window.app);
  }
  const result = await work(page, await context.newCDPSession(page));
  await context.close();
  if (wrong.length) throw new Error(`${library}: ${wrong[0]}`);
  return result;
}

try {
  // First: do all do the same?
  const outcomes = {};
  for (const library of names)
    outcomes[library] = await inPage(library, (page) =>
      page.evaluate(async () => (await import('/page.js')).outcome()),
    );
  const [first] = names;
  for (const library of names)
    outcomes[library].forEach(({ name, text, isSettled }, at) => {
      if (!isSettled) throw new Error(`${library}: the page still changed after "${name}"`);
      if (text === outcomes[first][at].text) return;
      const [mine, other] = [text, outcomes[first][at].text].map((all) => all.split('\n'));
      const line = mine.findIndex((row, k) => row !== other[k]);
      throw new Error(`${library} after "${name}", row ${line}: ${mine[line]} and not ${other[line]}`);
    });
  console.log(`All ${names.length} apps have the same table after each of ${outcomes[first].length} steps.`);

  if (!process.argv.includes('--check')) {
    const results = Object.fromEntries(names.map((name) => [name, { start: [], memory: [], steps: {} }]));
    for (let round = 1; round <= ROUNDS; round++) {
      for (const step of Object.keys(steps))
        for (const library of shuffled(names)) {
          const times = await inPage(library, (page) =>
            page.evaluate(
              async ([step, warmup, samples]) => (await import('/page.js')).measure(step, warmup, samples),
              [step, WARMUP, SAMPLES],
            ),
          );
          (results[library].steps[step] ??= []).push(times);
        }
      for (const library of shuffled(names))
        results[library].memory.push(
          await inPage(library, async (page, devtools) => {
            const heap = async () => {
              for (let k = 0; k < 3; k++) await devtools.send('HeapProfiler.collectGarbage');
              const { usedSize } = await devtools.send('Runtime.getHeapUsage');
              return usedSize;
            };
            const empty = await heap();
            await page.evaluate(() => window.app.create(10_000));
            const filled = await heap();
            await page.evaluate(async () => {
              for (let k = 0; k < 5; k++) await window.app.create(1000);
              await window.app.clear();
            });
            return { empty, filled, cleared: await heap() };
          }),
        );
      process.stderr.write(`round ${round} of ${ROUNDS}\n`);
    }
    for (let k = 0; k < STARTS; k++)
      for (const library of shuffled(names))
        results[library].start.push(
          await inPage(undefined, async (page, devtools) => {
            await devtools.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
            return page.evaluate(async (url) => (await import('/page.js')).start(url), `/${library}/counter.js`);
          }),
        );

    const kB = (bytes) => Number((bytes / 1000).toFixed(1));
    const MB = (bytes) => Number((bytes / 1e6).toFixed(2));
    const summary = {};
    for (const library of names) {
      const { start, memory, steps } = results[library];
      const size = (app) => ({
        min: kB(Buffer.byteLength(code[library][app])),
        gzip: kB(gzipSync(code[library][app], { level: 9 }).length),
        brotli: kB(brotliCompressSync(code[library][app]).length),
      });
      summary[library] = {
        versions: Object.fromEntries(libraries[library].packages.map((name) => [name, versionOf(name)])),
        size: { counter: size('counter'), table: size('table') },
        start: Number(median(start).toFixed(1)),
        steps: Object.fromEntries(
          Object.entries(steps).map(([step, rounds]) => [step, Number(median(rounds.flat()).toFixed(2))]),
        ),
        memory: Object.fromEntries(
          ['empty', 'filled', 'cleared'].map((key) => [key, MB(median(memory.map((each) => each[key])))]),
        ),
      };
    }
    const machine = {
      processor: os.cpus()[0]?.model,
      memory: `${Math.round(os.totalmem() / 2 ** 30)} GB`,
      system: `${os.platform()} ${os.release()}`,
      node: process.version,
      chromium: browser.version(),
    };
    const date = new Date().toISOString().slice(0, 16).replace(':', '');
    const settings = { ROUNDS, WARMUP, SAMPLES, STARTS, SLOWER };
    mkdirSync(`${here}results`, { recursive: true });
    writeFileSync(
      `${here}results/${date}.json`,
      `${JSON.stringify({ date, machine, settings, summary, samples: results })}\n`,
    );

    const { apps, updates } = tables({ summary });
    console.log(`\n${apps}\n\n${updates}`);
  }
} finally {
  await browser.close();
  server.close();
}
