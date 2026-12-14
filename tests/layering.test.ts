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

// A plain dependency could install a second engine beside the app's own, and signals from one copy
// are not tracked by the other. A missing peer would only fail in a stricter installer than ours.
type Manifest = { dependencies?: Record<string, string>; peerDependencies?: Record<string, string> };
const manifests = import.meta.glob<Manifest>('../packages/*/package.json', { import: 'default', eager: true });

test('every package takes the BrishStack packages it imports as peers, and only as peers', () => {
  for (const [folder, allowed] of Object.entries(ALLOWED)) {
    const { dependencies = {}, peerDependencies = {} } = manifests[`../packages/${folder}/package.json`] ?? {};
    // What runs in an app has no dependencies at all; the compiler is a build tool.
    const unwanted = Object.keys(dependencies).filter(
      (name) => folder !== 'compiler' || name.startsWith('@brishstack/'),
    );
    expect(unwanted, folder).toEqual([]);
    expect(Object.keys(peerDependencies).sort(), folder).toEqual(allowed.map((name) => `@brishstack/${name}`).sort());
  }
});
