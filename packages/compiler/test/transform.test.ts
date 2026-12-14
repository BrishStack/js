import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { expect, test } from 'vitest';
import brishstackEsbuild from '../src/esbuild.js';
import { transform } from '../src/index.js';
import brishstackVite from '../src/vite.js';

const compile = (code: string, options: Partial<Parameters<typeof transform>[1]> = {}) =>
  transform(code, { filename: 'app.tsx', sourceMap: false, ...options }).code;

test('imports what it uses, once, from one module', () => {
  const code = compile('export const a = <p class="x">{n()}</p>;\nexport const b = <p class="x">{n()}</p>;');
  expect(code.match(/from "@brishstack\/web"/g)).toHaveLength(1);
  expect(code.match(/<p class=\\"x\\">|<p class="x">/g)).toHaveLength(1);
});

test('leaves a file without JSX importing nothing', () => {
  expect(compile('export const n = 1;')).toBe('export const n = 1;');
});

test('declares templates before code that runs ahead of a late import', () => {
  const code = compile("import a from 'a';\nexport const x = <p />;\nimport b from 'b';");
  expect(code.indexOf('template as')).toBeGreaterThan(-1);
  expect(code.indexOf('const _tmpl')).toBeLessThan(code.indexOf('export const x'));
});

test.each([
  ['a table row outside tbody', '<table><tr><td>x</td></tr></table>', /rearrange/],
  ['a div in a paragraph', '<p><div /></p>', /rearrange/],
  ['a link in a link', '<a><a /></a>', /rearrange/],
  ['a handler written as a string', '<p onClick="go()" />', /never compiled/],
  ['spread children', '<p>{...items}</p>', /Spread children/],
])('refuses %s', (_, jsx, message) => {
  expect(() => compile(`const x = ${jsx};`)).toThrow(message);
});

test('keeps types unless asked to strip them', () => {
  const source = "import type { A } from 'a';\nimport { tip } from 'b';\nconst x: A = <p use:tip={1} />;";
  expect(compile(source)).toContain(': A');
  const stripped = compile(source, { stripTypes: true });
  expect(stripped).not.toContain(': A');
  // Used by `use:tip` only, and still imported.
  expect(stripped).toMatch(/import \{ tip \} from ['"]b['"]/);
});

test('marks templates of custom elements to be imported into the document', () => {
  expect(compile('const x = <my-thing />;')).toMatch(/"<my-thing><\/my-thing>", undefined, true/);
});

test('returns a source map that names the file', () => {
  const { map } = transform('const x = <p>{n()}</p>;', { filename: 'app.tsx' });
  expect((map as { sources: string[] }).sources).toEqual(['app.tsx']);
});

test('the Vite plugin compiles .tsx and .jsx only', () => {
  const plugin = brishstackVite();
  plugin.config();
  expect(plugin.transform('const x = <p />;', '/a/app.tsx?v=1')?.code).toContain('@brishstack/web');
  expect(plugin.transform('const x = 1;', '/a/app.ts')).toBeNull();
});

test('the esbuild plugin and the bsc command build a project', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bsc-'));
  try {
    mkdirSync(join(dir, 'src/sub'), { recursive: true });
    writeFileSync(join(dir, 'src/sub/view.tsx'), 'export const view = (n: () => number) => <p>{n()}</p>;\n');
    writeFileSync(join(dir, 'src/types.d.ts'), 'export type A = 1;\n');

    const bundled = await build({
      entryPoints: [join(dir, 'src/sub/view.tsx')],
      bundle: true,
      write: false,
      format: 'esm',
      external: ['@brishstack/*'],
      plugins: [brishstackEsbuild()],
    });
    expect(bundled.outputFiles[0]!.text).toContain('@brishstack/web');

    const cli = new URL('../dist/cli.js', import.meta.url).pathname;
    execFileSync(process.execPath, [cli, join(dir, 'src'), '--out-dir', join(dir, 'out')]);
    const out = readFileSync(join(dir, 'out/sub/view.js'), 'utf8');
    expect(out).toContain('@brishstack/web');
    expect(out).not.toContain(': () => number');
    expect(out).toContain('//# sourceMappingURL=view.js.map');
    expect(() => readFileSync(join(dir, 'out/types.d.js'))).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
