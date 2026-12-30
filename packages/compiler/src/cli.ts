#!/usr/bin/env node
// `bsc <src> --out-dir <dir>`: compile a library's sources, one output file for each. A library with elements of its
// own is compiled twice: with `--generate server` into another folder too.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { transform } from './transform.js';

const usage = 'usage: bsc <src> --out-dir <dir> [--generate dom|server]';

function sources(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return [];
    const child = join(path, entry.name);
    if (entry.isDirectory()) return sources(child);
    return /(?<!\.d)\.[cm]?[jt]sx?$/.test(entry.name) ? [child] : [];
  });
}

/** Programmatic entry point for `bsc` and `@brishstack/cli` forwarding. */
export async function runCli(
  argv: string[],
  options: { cwd?: string; print?: (text: string) => void } = {},
): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const print = options.print ?? ((text: string) => console.error(text));
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      options: { 'out-dir': { type: 'string' }, generate: { type: 'string', default: 'dom' } },
      allowPositionals: true,
    });
    const [rawFrom] = positionals;
    const rawOut = values['out-dir'];
    const { generate } = values;
    if (!rawFrom || !rawOut || positionals.length > 1 || (generate !== 'dom' && generate !== 'server'))
      throw new Error(usage);
    const from = resolve(cwd, rawFrom);
    const out = resolve(cwd, rawOut);
    const root = statSync(from).isDirectory() ? from : dirname(from);
    for (const file of sources(from)) {
      // The output is ES modules: CommonJS sources would be written as something they are not.
      if (/\.c[jt]sx?$/.test(file)) throw new Error(`${file}: CommonJS sources are not supported`);
      const target = join(out, relative(root, file).replace(/\.([cm]?)[jt]sx?$/, '.$1js'));
      const { code, map } = transform(readFileSync(file, 'utf8'), {
        filename: resolve(file),
        generate,
        sourceFileName: relative(dirname(target), file),
        stripTypes: true,
      });
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, `${code}\n//# sourceMappingURL=${basename(target)}.map\n`);
      writeFileSync(`${target}.map`, JSON.stringify(map));
    }
    return 0;
  } catch (error) {
    print(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const script = process.argv[1];
if (script && existsSync(script) && realpathSync(script) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await runCli(process.argv.slice(2));
}
