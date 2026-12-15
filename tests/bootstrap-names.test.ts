// Decision 9: BrishStack shares Bootstrap 5's `bs` prefix, so no token or attribute of ours may
// reuse a name Bootstrap defines: pages that load both must not clash. Checked against the
// names in Bootstrap's published CSS and JavaScript.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const NAMES = /(?:--bs-|data-bs-)[a-z0-9-]*[a-z0-9]/g;
const names = (text: string) => new Set(text.match(NAMES));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : /\.(ts|tsx|css)$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );

test('no --bs-* property or data-bs-* attribute of ours is one Bootstrap 5 defines', () => {
  const require = createRequire(import.meta.url);
  const dist = join(dirname(require.resolve('bootstrap/package.json')), 'dist');
  const bootstrap = names(
    readFileSync(join(dist, 'css/bootstrap.css'), 'utf8') + readFileSync(join(dist, 'js/bootstrap.js'), 'utf8'),
  );
  expect(bootstrap.size).toBeGreaterThan(100);
  const packages = fileURLToPath(new URL('../packages', import.meta.url));
  const ours = names(
    readdirSync(packages)
      .flatMap((name) => files(join(packages, name, 'src')))
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n'),
  );
  expect(ours.size).toBeGreaterThan(0);
  expect([...ours].filter((name) => bootstrap.has(name))).toEqual([]);
});
