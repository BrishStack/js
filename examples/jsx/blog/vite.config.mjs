import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

function blogSsr() {
  return {
    name: 'blog-ssr',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        try {
          if (path === '/api/posts') {
            const { loadPosts } = await server.ssrLoadModule('/src/entry-server.tsx');
            res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(await loadPosts()));
            return;
          }
          if (path === '/') {
            const template = await readFile(join(server.config.root, 'index.html'), 'utf8');
            const transformed = await server.transformIndexHtml(path, template);
            const { render } = await server.ssrLoadModule('/src/entry-server.tsx');
            res
              .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
              .end(transformed.replace('<!--app-->', await render()));
            return;
          }
          next();
        } catch (error) {
          server.ssrFixStacktrace(error);
          next(error);
        }
      });
    },
    configurePreviewServer(server) {
      const clientDir = join(server.config.root, 'dist/client');
      const serverEntry = join(server.config.root, 'dist/server/entry-server.js');
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        try {
          if (path === '/api/posts') {
            const { loadPosts } = await import(serverEntry);
            res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(await loadPosts()));
            return;
          }
          if (path === '/') {
            const page = await readFile(join(clientDir, 'index.html'), 'utf8');
            const { render } = await import(serverEntry);
            res
              .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
              .end(page.replace('<!--app-->', await render()));
            return;
          }
          next();
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  server: { port: 2747 },
  preview: { port: 2747 },
  // The plugin compiles for the server in a server build (`vite build --ssr`), and for the browser otherwise.
  plugins: [blogSsr(), brishstack()],
  // A Node test is a server build: it renders to a string.
  test: { environment: 'node' },
});
