/// <reference types="vite/client" />
import { expect, test } from 'vitest';

// Dependencies point one way: signals <- js <- web, and signals <- store. A renderer other than
// the DOM one, or a server, relies on this.
const ALLOWED: Record<string, string[]> = {
  signals: [],
  core: ['signals'],
  store: ['signals'],
  web: ['signals', 'js'],
  // A build tool: the packages its output imports are the app's dependencies, not its own.
  compiler: [],
};

const sources = import.meta.glob<string>('../packages/*/src/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const SPECIFIER = /(?:\bfrom\s+|\bimport\s+|\bimport\(\s*|\bdeclare module\s+)'([^']+)'/g;

test('every package is checked', () => {
  const folders = new Set(Object.keys(sources).map((path) => path.split('/')[2]));
  expect([...folders].sort()).toEqual(Object.keys(ALLOWED).sort());
});

test('no package imports against the dependency direction or out of its own sources', () => {
  const broken: string[] = [];
  for (const [path, code] of Object.entries(sources)) {
    const [, , folder = '', , ...rest] = path.split('/');
    // Comments hold example imports.
    const bare = code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const [, spec = ''] of bare.matchAll(SPECIFIER)) {
      if (spec.startsWith('.')) {
        const depth = spec.split('/').filter((part) => part === '..').length;
        if (depth > rest.length - 1) broken.push(`${path}: ${spec} leaves the package`);
      } else if (spec.startsWith('@brishstack/')) {
        const name = spec.split('/')[1] ?? '';
        const own = folder === 'core' ? 'js' : folder;
        if (name !== own && !ALLOWED[folder]?.includes(name)) broken.push(`${path}: ${spec}`);
      }
    }
  }
  expect(broken).toEqual([]);
});

// Required @brishstack/* edges are declared as plain dependencies so installers pull them in
// automatically while keeping the one-way dependency graph strictly enforced.
type Manifest = {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
};
/** What a package works with when the project has it. Each is optional: nobody has to install it. */
const PEERS: Record<string, string[]> = {
  core: ['typescript'],
  web: ['@brishstack/compiler', 'typescript'],
  compiler: ['esbuild', 'rollup', 'vite'],
};
const manifests = import.meta.glob<Manifest>('../packages/*/package.json', { import: 'default', eager: true });

test('every package declares only the allowed BrishStack packages as dependencies', () => {
  for (const [folder, allowed] of Object.entries(ALLOWED)) {
    const {
      dependencies = {},
      peerDependencies = {},
      peerDependenciesMeta = {},
    } = manifests[`../packages/${folder}/package.json`] ?? {};
    const expected = allowed.map((name) => `@brishstack/${name}`).sort();
    // Runtime packages declare only their allowed @brishstack/* dependencies; the compiler is a build tool.
    const brishDeps = Object.keys(dependencies)
      .filter((name) => folder !== 'compiler' || name.startsWith('@brishstack/'))
      .sort();
    expect(brishDeps, folder).toEqual(expected);
    const peers = Object.keys(peerDependencies);
    expect(peers, folder).toEqual(PEERS[folder] ?? []);
    expect(
      peers.filter((name) => !peerDependenciesMeta[name]?.optional),
      folder,
    ).toEqual([]);
  }
});
