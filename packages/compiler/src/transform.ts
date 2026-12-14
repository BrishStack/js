import { transformSync } from '@babel/core';
import typescript from '@babel/plugin-transform-typescript';
import brishstackJsx, { type PluginOptions } from './plugin.js';

export interface TransformOptions extends PluginOptions {
  /** The file's path: its extension says whether it holds TypeScript, and it names the source map. */
  filename: string;
  /** Remove the types as well, for tools that do not. */
  stripTypes?: boolean;
  /** `true` (default) returns a map, `'inline'` puts it in the code. */
  sourceMap?: boolean | 'inline';
}

export interface TransformResult {
  code: string;
  map: object | null;
}

/** Compile the JSX in `code`. */
export function transform(code: string, options: TransformOptions): TransformResult {
  const { filename, stripTypes = false, sourceMap = true, moduleName } = options;
  const typed = /\.[cm]?tsx?$/.test(filename);
  const plugins: unknown[] = [[brishstackJsx, moduleName ? { moduleName } : {}]];
  if (typed && stripTypes) plugins.push([typescript, { isTSX: true, allExtensions: true }]);
  const result = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceMaps: sourceMap,
    parserOpts: { plugins: typed ? ['jsx', 'typescript'] : ['jsx'] },
    plugins: plugins as never,
  });
  return { code: result!.code!, map: result!.map ?? null };
}
