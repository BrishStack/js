#!/usr/bin/env node
// Serves this example on this machine: its own files, and the @brishstack packages it depends on,
// wherever npm installed them.
//
//   npm start            (or: node serve.mjs [port])
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const port = Number(process.argv[2] ?? 4173);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json' };

/** The file a path names, and the folder it must stay in. */
function locate(pathname) {
  const found = /^\/node_modules\/(@[^/]+\/[^/]+)\/(.+)$/.exec(pathname);
  if (found) {
    const base = dirname(require.resolve(`${found[1]}/package.json`));
    return [join(base, found[2]), base];
  }
  return [join(here, pathname.endsWith('/') ? `${pathname}index.html` : pathname), here];
}

createServer(async (request, response) => {
  try {
    const [file, base] = locate(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    // Nothing outside this example or its packages, however the path is written.
    if (!file.startsWith(base.endsWith(sep) ? base : `${base}${sep}`)) throw new Error('outside');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8` });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
