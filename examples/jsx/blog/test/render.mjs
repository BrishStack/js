// The server build renders the page in any server runtime: Node.js, Bun and Deno.
//   node test/render.mjs | bun test/render.mjs | deno run --allow-read --allow-env test/render.mjs
// Run `npm run build` first.
const { render } = await import(new URL('../dist/server/entry-server.js', import.meta.url).href);
const html = await render();
const checks = {
  'every post': (html.match(/<article/g) ?? []).length === 3,
  'hydration keys': html.includes(' data-hk="'),
  'the posts sent along': html.includes('<script type="application/json" data-bs-data>{"posts":'),
};
const failed = Object.entries(checks).filter(([, ok]) => !ok);
console.log(failed.length ? `FAIL: ${failed.map(([name]) => name).join(', ')}` : 'PASS');
if (failed.length) throw new Error('the page did not render');
