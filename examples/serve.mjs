#!/usr/bin/env node
// A static file server for the examples, serving the repository on this machine only.
//
//   node examples/serve.mjs [port]
//
// `python3 -m http.server` queues only a few connections and resets some of the many module
// requests of a page without a bundler, which then stays blank.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] ?? 4173);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    let file = join(root, decodeURIComponent(pathname));
    // Nothing outside the repository, however the path is written.
    if (!`${file}${sep}`.startsWith(root)) throw new Error('outside the repository');
    if (pathname.endsWith('/')) file = join(file, 'index.html');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8` });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/examples/html/todos/`));
