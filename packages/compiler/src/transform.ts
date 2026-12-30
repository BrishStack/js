import { transformSync } from '@babel/core';
import typescript from '@babel/plugin-transform-typescript';
import brishstackJsx, { type PluginOptions } from './plugin.js';

/** What a library names its files compiled for a server by, in the `exports` of its package.json. */
export const SERVER_CONDITION = 'brishstack-server';

export interface TransformOptions extends PluginOptions {
  /** The file's path: its extension says whether it holds TypeScript, and it names the source map. */
  filename: string;
  /** Remove the types as well, for tools that do not. */
  stripTypes?: boolean;
  /** The source's name in the map (default: the file's name). */
  sourceFileName?: string;
  /** `true` (default) returns a map, `'inline'` puts it in the code. */
  sourceMap?: boolean | 'inline';
}

export interface TransformResult {
  code: string;
  map: object | null;
}

/** Compile the JSX in `code`. */
export function transform(code: string, options: TransformOptions): TransformResult {
  const { filename, sourceFileName, stripTypes = false, sourceMap = true, moduleName, generate } = options;
  const typed = /\.[cm]?tsx?$/.test(filename);
  // A `.ts` file has no JSX, and `<T>x` there is a type assertion.
  const jsx = !/\.[cm]?ts$/.test(filename);
  const plugins: unknown[] = [
    [brishstackJsx, { ...(moduleName ? { moduleName } : {}), ...(generate ? { generate } : {}) }],
  ];
  if (typed && stripTypes) plugins.push([typescript, { isTSX: jsx, allExtensions: true }]);
  const result = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceMaps: sourceMap,
    ...(sourceFileName ? { sourceFileName } : {}),
    parserOpts: { plugins: [...(jsx ? ['jsx' as const] : []), ...(typed ? ['typescript' as const] : [])] },
    plugins: plugins as never,
  });
  return { code: result!.code!, map: result!.map ?? null };
}
