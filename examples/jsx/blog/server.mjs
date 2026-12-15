// The server: renders each page with dist/server, and serves dist/client. Run `npm run build` first.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const client = join(root, 'dist/client');
const { render } = await import('./dist/server/entry-server.js');
const page = await readFile(join(client, 'index.html'), 'utf8');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const port = Number(process.env.PORT ?? 3000);

createServer(async (request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  try {
    if (path === '/') {
      const html = page.replace('<!--app-->', await render());
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
    } else if (path === '/api/posts') {
      // The same data the server rendered; the browser asks for it only when it was not sent.
      const { loadPosts } = await import('./dist/server/entry-server.js');
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(await loadPosts()));
    } else {
      // A built file, and nothing outside dist/client.
      const file = normalize(join(client, path));
      if (!file.startsWith(client)) throw Object.assign(new Error('outside'), { code: 'ENOENT' });
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    }
  } catch (error) {
    const missing = error.code === 'ENOENT' || error.code === 'EISDIR';
    response.writeHead(missing ? 404 : 500).end(missing ? 'Not found' : 'Server error');
    if (!missing) console.error(error);
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
