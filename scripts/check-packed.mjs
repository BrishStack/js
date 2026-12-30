#!/usr/bin/env node
// Installs the packed packages into an empty project and checks what a user gets.
//
//   npm run build && npm run check:packed
import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const tsc = process.env.TSC ?? join(root, 'node_modules/.bin/tsc');
const temp = mkdtempSync(join(tmpdir(), 'brishstack-packed-'));
const app = join(temp, 'app');
const failures = [];

const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: 'pipe' });
const write = (name, content) => writeFileSync(join(app, name), content);

function report(label, passed, detail = label) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
  if (!passed) failures.push(detail);
}

/** Run a command and record the failure; `expected`, when given, is an error the command must end with. */
function check(label, command, args, expected) {
  let error;
  try {
    run(command, args, app);
  } catch (err) {
    error = `${err.stdout}${err.stderr}`;
  }
  const passed = expected ? error?.includes(expected) : error === undefined;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
  if (!passed) failures.push(`${label}\n${error ?? `expected an error containing: ${expected}`}`);
}

/** Type-check `files` as a project of their own. */
function types(label, files, options, expected) {
  const compilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: false,
    module: 'nodenext',
    target: 'es2022',
    types: [],
    jsx: 'react-jsx',
    jsxImportSource: '@brishstack/js',
    ...options,
  };
  write(`tsconfig.${label}.json`, JSON.stringify({ compilerOptions, files }));
  check(`types: ${label}`, tsc, ['-p', `tsconfig.${label}.json`], expected);
}

try {
  mkdirSync(app);
  run('npm', ['pack', '--workspace', 'packages', '--pack-destination', temp], root);
  const tarballs = globSync('*.tgz', { cwd: temp }).map((file) => join(temp, file));
  write('package.json', JSON.stringify({ name: 'app', private: true, type: 'module' }));
  // Not --prefer-offline: cached metadata older than a dependency's latest release makes npm report
  // that a version that exists does not (ETARGET), whenever Babel or another dependency publishes.
  run('npm', ['install', '--no-audit', '--no-fund', ...tarballs], app);

  // Two engines would break reactivity between the packages.
  const engines = globSync('**/@brishstack/signals/package.json', { cwd: join(app, 'node_modules') });
  report('one copy of @brishstack/signals', engines.length === 1, `copies: ${engines.join(', ')}`);

  const entries = [
    '@brishstack/signals',
    '@brishstack/signals/internal',
    '@brishstack/js',
    '@brishstack/js/internal',
    '@brishstack/js/async',
    '@brishstack/js/jsx-runtime',
    '@brishstack/js/jsx-dev-runtime',
    '@brishstack/store',
    '@brishstack/store/devtools',
    '@brishstack/store/define',
    '@brishstack/store/persist',
    '@brishstack/web',
    '@brishstack/web/html',
    '@brishstack/web/server',
    '@brishstack/web/hydrate',
    '@brishstack/web/tooling',
    '@brishstack/compiler',
    '@brishstack/compiler/vite',
    '@brishstack/compiler/esbuild',
  ];
  write('entries.mjs', entries.map((entry) => `await import('${entry}');`).join('\n'));
  check('every entry imports in Node', process.execPath, ['entries.mjs']);
  write('view.tsx', 'export const view = (n: () => number) => <p>{n()}</p>;\n');
  check('the bsc command compiles', join(app, 'node_modules/.bin/bsc'), ['view.tsx', '--out-dir', 'out']);

  // A page without a bundler maps each public entry to a file and nothing more, so the runtime may
  // import only relative paths and public entries: no `#name` imports, no other packages.
  const runtime = ['signals', 'core', 'store', 'web'];
  const servable = new Set(
    runtime.flatMap((folder) => {
      const { name, exports } = JSON.parse(readFileSync(join(root, 'packages', folder, 'package.json'), 'utf8'));
      return Object.keys(exports).map((key) => (key === '.' ? name : `${name}${key.slice(1)}`));
    }),
  );
  const strays = runtime.flatMap((folder) =>
    globSync('**/*.js', { cwd: join(root, 'packages', folder, 'dist') }).flatMap((file) => {
      const code = readFileSync(join(root, 'packages', folder, 'dist', file), 'utf8');
      return [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)]
        .map((match) => match[1])
        .filter((spec) => !spec.startsWith('.') && !servable.has(spec))
        .map((spec) => `${folder}/dist/${file}: ${spec}`);
    }),
  );
  report('the runtime imports only what an import map can serve', strays.length === 0, strays.join('\n'));

  // Development warnings reach an app only when it asks for them.
  write(
    'dev.mjs',
    "import { createRoot, Show } from '@brishstack/js';\ncreateRoot(() => Show({ when: () => 1, children: 'x' })());\n",
  );
  const warnings = (...flags) =>
    spawnSync(process.execPath, [...flags, 'dev.mjs'], { cwd: app, encoding: 'utf8' }).stderr.includes(
      'got a function',
    );
  report('no development warnings by default', !warnings());
  report('development warnings with the `development` condition', warnings('--conditions=development'));
  for (const [label, conditions, expected] of [
    ['a production bundle holds no warning text', [], false],
    ['a development bundle does', ['development'], true],
  ]) {
    const out = buildSync({
      entryPoints: [join(app, 'dev.mjs')],
      bundle: true,
      minify: true,
      write: false,
      format: 'esm',
      conditions,
      logLevel: 'error',
    });
    report(label, out.outputFiles[0].text.includes('got a function') === expected);
  }

  // A server has no DOM types, and needs none for state.
  write(
    'server.ts',
    [
      "import { store } from '@brishstack/store';",
      "import { defineStore } from '@brishstack/store/define';",
      "import { devtools } from '@brishstack/store/devtools';",
      "import { persisted } from '@brishstack/store/persist';",
      'const [state, set] = store({ n: 1 });',
      "set('n', 2);",
      'const storage = { getItem: () => null, setItem: () => {} };',
      "const made = defineStore({ n: 0 }, () => ({}), { middleware: [devtools(), persisted({ key: 'k', storage })] });",
      'export const n: number = state.n + made.state.n;',
    ].join('\n'),
  );
  types('store without DOM types', ['server.ts'], { lib: ['ES2022'] });

  // One import of the renderer gives every file its elements.
  write('entry.tsx', "import { render } from '@brishstack/web';\nrender(() => 'x', document.body);\n");
  write(
    'other.tsx',
    'import type { Renderable } from \'@brishstack/js\';\nexport const a = <div id="a" />;\nexport const n: Renderable = document.body;\n',
  );
  types('elements with the DOM renderer', ['entry.tsx', 'other.tsx'], { lib: ['ES2022', 'DOM'] });
  // The html entry is the renderer too: pages without a build step import nothing else of it.
  write(
    'html-only.ts',
    "import { html } from '@brishstack/web/html';\nimport type { Renderable } from '@brishstack/js';\nexport const view = html`<p></p>`;\nexport const n: Renderable = document.createElement('p');\n",
  );
  types('nodes render with only the html entry', ['html-only.ts'], { lib: ['ES2022', 'DOM'] });
  write('bare.tsx', 'export const a = <div />;\n');
  types('no elements without a renderer', ['bare.tsx'], { lib: ['ES2022', 'DOM'] }, "Property 'div' does not exist");
} finally {
  rmSync(temp, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${failures.join('\n\n')}`);
  process.exitCode = 1;
}
