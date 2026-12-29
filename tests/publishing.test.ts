/// <reference types="vite/client" />
// What a package needs to be published, and what decision 3 asks: one version for all five.
import { expect, test } from 'vitest';

interface Manifest {
  name: string;
  version: string;
  private?: boolean;
  description?: string;
  license?: string;
  author?: string;
  homepage?: string;
  bugs?: string;
  keywords?: string[];
  repository?: { type: string; url: string; directory: string };
  publishConfig?: { access: string; provenance: boolean };
  files: string[];
  exports: Record<string, unknown>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const manifests = import.meta.glob<Manifest>('../packages/*/package.json', { import: 'default', eager: true });
const readmes = import.meta.glob<string>('../packages/*/README.md', { query: '?raw', import: 'default', eager: true });
const licences = import.meta.glob<string>('../packages/*/LICENSE', { query: '?raw', import: 'default', eager: true });
const folders = Object.keys(manifests).map((path) => path.split('/')[2]!);
const manifest = (folder: string) => manifests[`../packages/${folder}/package.json`]!;

test('there are five packages, each with a licence', () => {
  expect(folders.sort()).toEqual(['compiler', 'core', 'signals', 'store', 'web']);
  expect(Object.keys(licences)).toHaveLength(5);
});

test.each(folders)('%s has what npm and its page need', (folder) => {
  const pkg = manifest(folder);
  expect(pkg.private).toBeUndefined();
  expect(pkg).toMatchObject({
    license: 'MIT',
    author: 'BrishStack',
    bugs: 'https://github.com/BrishStack/js/issues',
    homepage: `https://github.com/BrishStack/js/tree/main/packages/${folder}#readme`,
    repository: { type: 'git', url: 'git+https://github.com/BrishStack/js.git', directory: `packages/${folder}` },
    publishConfig: { access: 'public', provenance: true },
  });
  expect(pkg.description?.length).toBeGreaterThan(20);
  expect(pkg.keywords).toContain('brishstack');
  // Source maps and declaration maps point into `src`.
  expect(pkg.files).toEqual(['dist', 'src', '!dist/.tsbuildinfo']);
  expect(pkg.exports['./package.json']).toBe('./package.json');
  // npm shows the README alone: a relative link leads nowhere there.
  expect(readmes[`../packages/${folder}/README.md`]).not.toMatch(/\]\((?!https?:|#)/);
});

test('all five share one version, and ask for exactly that of each other', () => {
  const versions = new Set(folders.map((folder) => manifest(folder).version));
  expect(versions.size).toBe(1);
  const [version] = [...versions];
  for (const folder of folders) {
    for (const [name, range] of Object.entries({
      ...manifest(folder).dependencies,
      ...manifest(folder).peerDependencies,
    })) {
      if (!name.startsWith('@brishstack/')) continue;
      expect(range, `${folder} -> ${name}`).toBe(version);
    }
  }
});
