import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from '@babel/core';
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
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

test('writes a name of an imported module once: it cannot react', () => {
  const start = "import * as look from './look';\n";
  const once = compile(`${start}const x = <p class={look.title}>{look.text}</p>;`);
  expect(once).not.toMatch(/renderEffect|=> look/);
  expect(compile(`${start}const x = <C a={look.title} />;`)).toContain('a: look.title');
  // Everything else still follows: a call, what is inside, and another thing with the same name.
  for (const live of ['look.title()', 'look.sizes[props.size]', 'look.theme.name'])
    expect(compile(`${start}const X = (props) => <p class={${live}} />;`), live).toContain('renderEffect');
  expect(compile(`${start}const X = (look) => <p class={look.title} />;`)).toContain('renderEffect');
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

    // A library with a build for each side: the one for the server is taken only there.
    const lib = join(dir, 'node_modules/@brishstack/ui');
    mkdirSync(lib, { recursive: true });
    writeFileSync(
      join(lib, 'package.json'),
      '{"type":"module","exports":{"brishstack-server":"./server.js","default":"./page.js"}}',
    );
    writeFileSync(join(lib, 'server.js'), 'export const side = "for a server";');
    writeFileSync(join(lib, 'page.js'), 'export const side = "for a page";');
    writeFileSync(join(dir, 'app.js'), 'export { side } from "@brishstack/ui";');
    for (const generate of ['server', 'dom'] as const) {
      const expected = generate === 'server' ? 'for a server' : 'for a page';
      const made = await build({
        ...{ entryPoints: [join(dir, 'app.js')], bundle: true, write: false, format: 'esm' },
        plugins: [brishstackEsbuild({ generate })],
      });
      expect(made.outputFiles[0]!.text).toContain(expected);
      const ssr = generate === 'server';
      const vite = await viteBuild({
        ...{ root: dir, configFile: false, logLevel: 'silent', plugins: [brishstackVite()] },
        build: {
          write: false,
          ssr,
          rolldownOptions: { input: join(dir, 'app.js'), preserveEntrySignatures: 'strict' },
        },
      });
      expect(JSON.stringify(vite)).toContain(expected);
    }

    // Bundled from the source, so the test needs no build; in the repository, to find Babel.
    const cli = fileURLToPath(new URL('../../../node_modules/.cache/bsc-test.mjs', import.meta.url));
    await build({
      entryPoints: [fileURLToPath(new URL('../src/cli.ts', import.meta.url))],
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      outfile: cli,
    });
    execFileSync(process.execPath, [cli, join(dir, 'src'), '--out-dir', join(dir, 'out')]);
    execFileSync(process.execPath, [cli, join(dir, 'src'), '--out-dir', join(dir, 'server'), '--generate', 'server']);
    expect(readFileSync(join(dir, 'server/sub/view.js'), 'utf8')).toContain('@brishstack/web/server');
    const out = readFileSync(join(dir, 'out/sub/view.js'), 'utf8');
    expect(out).toContain('@brishstack/web');
    expect(out).not.toContain(': () => number');
    expect(out).toContain('//# sourceMappingURL=view.js.map');
    const map = JSON.parse(readFileSync(join(dir, 'out/sub/view.js.map'), 'utf8')) as { sources: string[] };
    expect(map.sources).toEqual(['../../src/sub/view.tsx']);
    writeFileSync(join(dir, 'src/old.cts'), 'export const a = 1;\n');
    expect(() =>
      execFileSync(process.execPath, [cli, join(dir, 'src'), '--out-dir', join(dir, 'out')], { stdio: 'pipe' }),
    ).toThrow(/CommonJS/);
    expect(() => readFileSync(join(dir, 'out/types.d.js'))).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The compiled module, parsed as plain TypeScript: any JSX left in it is a syntax error. */
const hasNoJsx = (code: string) =>
  expect(() =>
    parseSync(code, { babelrc: false, configFile: false, parserOpts: { plugins: ['typescript'] } }),
  ).not.toThrow();

test('compiles every construct the behaviour tests run', () => {
  const source = readFileSync(new URL('./runtime/dom.test.tsx', import.meta.url), 'utf8');
  hasNoJsx(compile(source));
  expect(compile(source, { stripTypes: true })).not.toContain(': () => unknown');
  // In the browser and on the server: Vite compiles the tests in a process coverage does not see.
  hasNoJsx(compile(source, { generate: 'server' }));
  const server = readFileSync(new URL('./server/render.test.tsx', import.meta.url), 'utf8');
  hasNoJsx(compile(server, { generate: 'server' }));
});

test.each([
  [
    'a ref that is a call or an inline function',
    'const x = <><p ref={make()} /><p ref={(el) => el} /><p ref={a!.b} /></>;',
  ],
  ['refs on components', 'let y; const x = <><C ref={y} /><C ref={(el) => el} /></>;'],
  ['a spread on a component, alone and with others', 'const x = <><C {...p} /><C a={1} {...p} b={f()} /></>;'],
  [
    'a spread with what spread cannot do',
    'const x = <p {...p} use:d innerHTML={h()} ref={r} on:go={go} class={c()}>{n()}</p>;',
  ],
  ['attribute names that are not identifiers', 'const x = <C data-a="1" on:b={f} {...p} />;'],
  [
    'properties written from code',
    'const x = <><p textContent={t} muted classList={{ a: true }} style="x" /><textarea value="a" /></>;',
  ],
  ['absent and boolean values', 'const x = <p hidden={true} title={null} data-x={undefined} lang={false} />;'],
  [
    'live writes on custom and ordinary elements',
    'const x = <><my-el a={n()} style={s()} /><p is="y" prop:v={n()} attr:w={n()} /></>;',
  ],
  ['member and this components', 'class A { render() { return <this.View><ui.a.B /></this.View>; } }'],
  ['many children and nothing', 'const x = <><C>a {b()} <i /></C><></><p>{null}{false}{"x"}{`y`}</p></>;'],
  ['conditions that need no memo', 'const x = <p>{flag && <b />}{n() && "text"}{f(a)}</p>;'],
  ['an await before the element', 'async function f() { const v = await g(); return <p>{v}</p>; }'],
  ['svg, mathml and a raw text element', 'const x = <><g /><mrow /><textarea>{t()}</textarea><br /></>;'],
])('compiles %s', (_, source) => {
  hasNoJsx(compile(source));
});

test.each([
  ['an empty expression as a value', 'const x = <p title={/* nothing */} />;', /has no value|must only be assigned/],
  ['await inside an element', 'async function f() { return <p title={await g()} />; }', /await/],
  ['a table cell outside a row', 'const x = <table><td /></table>;', /rearrange/],
])('refuses %s', (_, source, message) => {
  expect(() => compile(source)).toThrow(message);
});

test('takes the helpers from another module when told to', () => {
  expect(compile('const x = <p />;', { moduleName: 'my-web' })).toContain('from "my-web"');
  const plugin = brishstackVite({ moduleName: 'my-web' });
  // Plain Rollup: no `config` call, so types are removed too.
  expect(plugin.transform('const x: number = 1; const y = <p />;', '/a/b.tsx')?.code).not.toContain(': number');
});

test.each([
  ['an await in a component prop', 'async () => <div><C a={await x} /></div>;'],
  ['an await in component children', 'async () => <C>a{await x}</C>;'],
  ['a yield in markup', 'function* g() { return <div>{yield 1}</div>; }'],
])('refuses %s', (_, source) => {
  expect(() => compile(source)).toThrow(/inside JSX/);
});

test('reads a .ts file as TypeScript without JSX', () => {
  const source = 'const n = <number>y;';
  expect(transform(source, { filename: 'util.ts', stripTypes: true, sourceMap: false }).code).toBe('const n = y;');
  expect(transform(source, { filename: 'util.mts', sourceMap: false }).code).toContain('<number> y');
});

test('names the source in a map as asked', () => {
  const { map } = transform('const x = 1;', { filename: '/a/src/x.ts', sourceFileName: '../src/x.ts' });
  expect((map as { sources: string[] }).sources).toEqual(['../src/x.ts']);
});

test('the esbuild plugin loads files only', () => {
  const filters: { filter: RegExp; namespace?: string }[] = [];
  brishstackEsbuild().setup({ onLoad: (options) => void filters.push(options) });
  expect(filters).toEqual([{ filter: expect.any(RegExp), namespace: 'file' }]);
});

test('compiles for the server when asked: markup as strings, no DOM helpers', () => {
  const code = compile('const x = <p class="a" onClick={go}>{n()}</p>;', { generate: 'server' });
  expect(code).toContain('from "@brishstack/web/server"');
  // The key goes after the tag name, and the only child is filled in by the browser.
  expect(code).toContain('["<p", " class=\\"a\\" data-ht>", "</p>"]');
  expect(code).not.toMatch(/template|insert|addEventListener|delegateEvents/);
  expect(code).not.toContain('go');
});

test('the Vite plugin compiles for the server in a server build, unless told otherwise', () => {
  const plugin = brishstackVite();
  plugin.config();
  expect(plugin.transform('const x = <p />;', '/a/app.tsx', { ssr: true })?.code).toContain('@brishstack/web/server');
  expect(plugin.transform('const x = <p />;', '/a/app.tsx', { ssr: false })?.code).toContain('from "@brishstack/web"');
  const dom = brishstackVite({ generate: 'dom' });
  expect(dom.transform('const x = <p />;', '/a/app.tsx', { ssr: true })?.code).toContain('from "@brishstack/web"');
});

test('everything server code imports, @brishstack/web/server exports', async () => {
  // Vitest turns imports into property reads, so a missing export would only show in real ESM.
  const server = await import('@brishstack/web/server');
  const source =
    'let el; const x = <C ref={el} a={b()} {...p}>{c() && <i/>}<p {...q}>t</p><style>{s}</style><div innerHTML={h} /></C>;';
  const code = compile(source, { generate: 'server' });
  const names = [...code.matchAll(/(\w+) as _\$/g)].map(([, name]) => name!);
  expect(names).toContain('use');
  expect(names.filter((name) => !(name in server))).toEqual([]);
});

test('the Vite plugin offers a port, and keeps the one the user chose', () => {
  expect(brishstackVite().config({}).server).toEqual({ port: 2747 });
  expect(brishstackVite().config({ server: { port: 5555 } }).server).toBeUndefined();
});
