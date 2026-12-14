#!/usr/bin/env node
// Reactive-core benchmark against solid-js.
//
//   npm run build && npm run bench
//
// Every scenario is written once against a tiny adapter, so the same graph and
// the same updates run on each library. Each (library, scenario) pair runs in
// its own Node process (no shared JIT state or heap), with a warm-up, a
// calibrated number of operations per sample, and the median of many samples;
// that is repeated for several rounds, interleaving the libraries, and the
// median of the rounds is reported.
//
// The speed gate: the process exits 1 unless the geometric mean of
// (our time / Solid time) over the scenarios is at most BENCH_MAX_MEAN and
// every single ratio is at most BENCH_MAX_SCENARIO.
//
// Environment:
//   BENCH_MAX_MEAN      gate on the geometric mean (default 1.0).
//   BENCH_MAX_SCENARIO  gate on each scenario (default 1.25).
//   BENCH_ROUNDS        rounds per pair (default 3).
//   BENCH_SCENARIOS     comma-separated scenario ids to run (default: all).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// solid-js's default Node entry is its server build, which has no reactivity:
// load the browser build explicitly.
const SOLID_ENTRY = 'node_modules/solid-js/dist/solid.js';

/* -------------------------------------------------------------------------- */
/* Adapters                                                                   */
/* -------------------------------------------------------------------------- */

// signal(v) -> [read, write]; memo(fn) -> read; effect(compute, sink): `sink`
// receives what the tracked `compute` returns; root(fn(dispose)); flush()
// completes pending updates (our writes flush synchronously, Solid 2 defers
// effects until flush()).
async function loadLibrary(name) {
  if (name === 'solid') {
    const S = await import(pathToFileURL(root + SOLID_ENTRY).href);
    return {
      signal: (value) => {
        const [read, set] = S.createSignal(value);
        // A bare set() queues a microtask, and this synchronous harness would
        // pile up one per write until the worker exits: write inside flush().
        return [read, (next) => S.flush(() => set(next))];
      },
      memo: (fn) => S.createMemo(fn),
      effect: (compute, sink) => {
        S.createEffect(compute, sink);
      },
      root: (fn) => S.createRoot(fn),
      flush: S.flush,
    };
  }
  const s = await import(pathToFileURL(`${root}packages/signals/dist/signal.js`).href);
  const o = await import(pathToFileURL(`${root}packages/signals/dist/owner.js`).href);
  return {
    signal: (value) => s.signal(value),
    memo: (fn) => s.memo(fn),
    effect: (compute, sink) => {
      s.effect(() => sink(compute()));
    },
    root: (fn) => o.createRoot(fn),
    flush: () => {},
  };
}

/* -------------------------------------------------------------------------- */
/* Scenarios                                                                  */
/* -------------------------------------------------------------------------- */

function check(condition, message) {
  if (!condition) throw new Error(`benchmark self-check failed: ${message}`);
}

/** Each setup builds its graph inside a root and returns `step` (one update, flushed) and `verify`. */
const scenarios = [
  {
    id: 'write',
    name: '1 signal -> 1 effect (write loop)',
    setup(lib) {
      let seen = -1;
      let i = 0;
      const [read, write] = lib.root(() => {
        const pair = lib.signal(0);
        lib.effect(pair[0], (v) => {
          seen = v;
        });
        return pair;
      });
      lib.flush();
      return {
        step() {
          write(++i);
          lib.flush();
        },
        verify() {
          check(seen === i && read() === i, `write: saw ${seen}, expected ${i}`);
        },
      };
    },
  },
  {
    id: 'fanout',
    name: 'fan-out: 1 signal -> 1,000 effects',
    setup(lib) {
      let runs = 0;
      let i = 0;
      const sink = () => {
        runs++;
      };
      const write = lib.root(() => {
        const [read, write] = lib.signal(0);
        for (let k = 0; k < 1000; k++) lib.effect(read, sink);
        return write;
      });
      lib.flush();
      return {
        step() {
          write(++i);
          lib.flush();
        },
        verify() {
          check(runs === 1000 * (i + 1), `fanout: ${runs} effect runs, expected ${1000 * (i + 1)}`);
        },
      };
    },
  },
  {
    id: 'diamond',
    name: 'diamond: 1 -> 2 -> 1',
    setup(lib) {
      let seen = -1;
      let i = 0;
      const write = lib.root(() => {
        const [a, write] = lib.signal(0);
        const b = lib.memo(() => a() + 1);
        const c = lib.memo(() => a() * 2);
        const d = lib.memo(() => b() + c());
        lib.effect(d, (v) => {
          seen = v;
        });
        return write;
      });
      lib.flush();
      return {
        step() {
          write(++i);
          lib.flush();
        },
        verify() {
          check(seen === 3 * i + 1, `diamond: saw ${seen}, expected ${3 * i + 1}`);
        },
      };
    },
  },
  {
    id: 'chain',
    name: 'memo chain of 1,000',
    setup(lib) {
      let seen = -1;
      let i = 0;
      const write = lib.root(() => {
        const [head, write] = lib.signal(0);
        let tail = head;
        for (let k = 0; k < 1000; k++) {
          const previous = tail;
          tail = lib.memo(() => previous() + 1);
        }
        lib.effect(tail, (v) => {
          seen = v;
        });
        return write;
      });
      lib.flush();
      return {
        step() {
          write(++i);
          lib.flush();
        },
        verify() {
          check(seen === i + 1000, `chain: saw ${seen}, expected ${i + 1000}`);
        },
      };
    },
  },
  {
    id: 'create',
    name: 'create and dispose 10,000 computations',
    setup(lib) {
      let runs = 0;
      let steps = 0;
      const sink = () => {
        runs++;
      };
      const [read] = lib.signal(1);
      return {
        step() {
          const dispose = lib.root((d) => {
            for (let k = 0; k < 10000; k++) lib.effect(read, sink);
            return d;
          });
          lib.flush();
          dispose();
          steps++;
        },
        verify() {
          check(runs === 10000 * steps, `create: ${runs} effect runs, expected ${10000 * steps}`);
        },
      };
    },
  },
  {
    id: 'dynamic',
    name: 'dynamic graph: 1,000 memos switching sources',
    setup(lib) {
      let seen = -1;
      let flag = true;
      const write = lib.root(() => {
        const [useA, setUseA] = lib.signal(true);
        const [a] = lib.signal(1);
        const [b] = lib.signal(2);
        const memos = [];
        for (let k = 0; k < 1000; k++) {
          // Every update flips useA, so every memo drops one source and picks up the other.
          memos.push(lib.memo(() => (useA() ? a() : b()) + k));
        }
        lib.effect(
          () => {
            let sum = 0;
            for (let k = 0; k < memos.length; k++) sum += memos[k]();
            return sum;
          },
          (v) => {
            seen = v;
          },
        );
        return setUseA;
      });
      lib.flush();
      return {
        step() {
          flag = !flag;
          write(flag);
          lib.flush();
        },
        verify() {
          check(seen === 499500 + (flag ? 1000 : 2000), `dynamic: saw ${seen}`); // sum of k over 0..999 is 499500
        },
      };
    },
  },
  {
    id: 'grid',
    name: 'layered grid: 10 x 100 memos, 3 reads each',
    setup(lib) {
      const width = 100;
      const layers = 10;
      let total = 0;
      let i = 0;
      const writes = [];
      const values = new Array(width).fill(1);
      lib.root(() => {
        let previous = [];
        for (let k = 0; k < width; k++) {
          const [read, write] = lib.signal(1);
          previous.push(read);
          writes.push(write);
        }
        for (let layer = 0; layer < layers; layer++) {
          const above = previous;
          previous = [];
          for (let k = 0; k < width; k++) {
            const x = above[k];
            const y = above[(k + 1) % width];
            const z = above[(k + 2) % width];
            previous.push(lib.memo(() => x() + y() + z()));
          }
        }
        for (let k = 0; k < width; k++) {
          const leaf = previous[k];
          let last = 0;
          lib.effect(leaf, (v) => {
            total += v - last;
            last = v;
          });
        }
      });
      lib.flush();
      return {
        step() {
          const k = (i * 37) % width;
          i++;
          values[k] = i;
          writes[k](i);
          lib.flush();
        },
        verify() {
          // Each source reaches every leaf through 3^layers paths in total (the grid wraps around).
          const expected = values.reduce((sum, v) => sum + v, 0) * 3 ** layers;
          check(total === expected, `grid: total ${total}, expected ${expected}`);
        },
      };
    },
  },
];

/* -------------------------------------------------------------------------- */
/* Worker: one library, one scenario                                          */
/* -------------------------------------------------------------------------- */

const WARMUP_MS = 400;
const SAMPLE_MS = 20;
const SAMPLES = 25;

function median(values) {
  const sorted = [...values].sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function worker(libName, scenarioId) {
  const lib = await loadLibrary(libName);
  const scenario = scenarios.find((s) => s.id === scenarioId);
  const { step, verify } = scenario.setup(lib);
  const gc = globalThis.gc ?? (() => {});

  // Warm up, and find how many steps fill one sample.
  let steps = 0;
  const warmStart = performance.now();
  while (performance.now() - warmStart < WARMUP_MS || steps < 10) {
    step();
    steps++;
  }
  const perStep = (performance.now() - warmStart) / steps;
  const batch = Math.max(1, Math.round(SAMPLE_MS / perStep));

  const samples = [];
  for (let s = 0; s < SAMPLES; s++) {
    gc();
    const start = performance.now();
    for (let k = 0; k < batch; k++) step();
    samples.push((performance.now() - start) / batch);
  }
  verify();
  process.stdout.write(`${JSON.stringify({ ms: median(samples) })}\n`);
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

function runPair(libName, scenarioId) {
  const out = execFileSync(
    process.execPath,
    [...process.execArgv, '--expose-gc', fileURLToPath(import.meta.url), '--worker', libName, scenarioId],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  return JSON.parse(out.trim().split('\n').at(-1)).ms;
}

function format(ms) {
  const us = ms * 1000;
  return us >= 100 ? `${us.toFixed(0)} us` : `${us.toFixed(2)} us`;
}

function limit(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!(value > 0)) throw new Error(`${name} must be a positive number, got "${process.env[name]}"`);
  return value;
}

function main() {
  const maxMean = limit('BENCH_MAX_MEAN', 1.0);
  const maxScenario = limit('BENCH_MAX_SCENARIO', 1.25);
  const libs = ['brishstack', 'solid'];
  const ours = libs.filter((l) => l !== 'solid');
  const rounds = limit('BENCH_ROUNDS', 3);
  if (!Number.isInteger(rounds))
    throw new Error(`BENCH_ROUNDS must be a whole number, got "${process.env.BENCH_ROUNDS}"`);
  const wanted = process.env.BENCH_SCENARIOS?.split(',').map((s) => s.trim());
  const unknown = wanted?.filter((id) => !scenarios.some((s) => s.id === id)) ?? [];
  if (unknown.length) throw new Error(`BENCH_SCENARIOS: unknown scenario "${unknown.join('", "')}"`);
  const selected = wanted ? scenarios.filter((s) => wanted.includes(s.id)) : scenarios;

  const solidVersion = JSON.parse(readFileSync(`${root}node_modules/solid-js/package.json`, 'utf8')).version;
  console.log(`node ${process.version}, ${os.cpus()[0]?.model ?? 'unknown cpu'}, ${os.platform()} ${os.arch()}`);
  console.log(
    `solid-js ${solidVersion} (entry ${SOLID_ENTRY}); rounds ${rounds}, ${SAMPLES} samples x ~${SAMPLE_MS} ms per round`,
  );
  console.log('time per update (median); ratio = ours / solid (lower is faster)\n');

  const results = new Map(); // scenario id -> lib -> ms
  for (const scenario of selected) {
    const perLib = new Map(libs.map((l) => [l, []]));
    for (let r = 0; r < rounds; r++) {
      for (const lib of libs) perLib.get(lib).push(runPair(lib, scenario.id));
    }
    results.set(scenario.id, new Map([...perLib].map(([l, v]) => [l, median(v)])));
    process.stderr.write(`  done: ${scenario.id}\n`);
  }

  const header = ['scenario', ...libs, ...ours.map((l) => `${l}/solid`)];
  const rows = selected.map((scenario) => {
    const r = results.get(scenario.id);
    const solid = r.get('solid');
    return [scenario.name, ...libs.map((l) => format(r.get(l))), ...ours.map((l) => (r.get(l) / solid).toFixed(2))];
  });
  const geo = ours.map((l) => {
    const logs = selected.map((s) => Math.log(results.get(s.id).get(l) / results.get(s.id).get('solid')));
    return Math.exp(logs.reduce((a, b) => a + b, 0) / logs.length);
  });
  rows.push(['geometric mean', ...libs.map(() => ''), ...geo.map((g) => g.toFixed(2))]);

  const widths = header.map((h, c) => Math.max(h.length, ...rows.map((row) => row[c].length)));
  const line = (cells) =>
    `| ${cells.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join(' | ')} |`;
  console.log(line(header));
  console.log(`|${widths.map((w, c) => (c === 0 ? '-'.repeat(w + 2) : `${'-'.repeat(w + 1)}:`)).join('|')}|`);
  for (const row of rows) console.log(line(row));

  console.log('');
  ours.forEach((l, k) => {
    const worst = Math.max(...selected.map((s) => results.get(s.id).get(l) / results.get(s.id).get('solid')));
    const pass = geo[k] <= maxMean && worst <= maxScenario;
    if (!pass) process.exitCode = 1;
    console.log(
      `${l}: geometric mean ${geo[k].toFixed(2)} (gate <= ${maxMean.toFixed(2)}), worst scenario ${worst.toFixed(2)} (gate <= ${maxScenario.toFixed(2)}): ${pass ? 'PASS' : 'FAIL'}`,
    );
  });
}

if (process.argv[2] === '--worker') {
  await worker(process.argv[3], process.argv[4]);
} else {
  main();
}
