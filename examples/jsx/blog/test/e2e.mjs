// The built app in Chromium, Firefox and WebKit: the page the server sends is taken over, not made
// again. Run `npm run build` first; it needs Playwright's browsers (`npx playwright install`).
//
//   npm run test:e2e
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const port = 3000 + Math.floor(Math.random() * 1000);
const url = `http://localhost:${port}/`;
const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist/client', '--port', String(port), '--strictPort'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: { ...process.env },
  stdio: ['ignore', 'pipe', 'inherit'],
  // Its own process group, so the whole tree (npx, then vite) can be stopped at the end.
  detached: true,
});
await new Promise((resolve, reject) => {
  server.stdout.on('data', resolve);
  server.on('exit', () => reject(new Error('the server stopped: run npm run build first')));
});

let failed = false;
try {
  for (const type of [chromium, firefox, webkit]) {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      const api = [];
      const errors = [];
      page.on('request', (request) => new URL(request.url()).pathname.startsWith('/api') && api.push(request.url()));
      page.on('pageerror', (error) => errors.push(String(error)));
      // Hold the script back, mark the server's elements and type, then let it hydrate.
      let release;
      const held = new Promise((resolve) => {
        release = resolve;
      });
      await page.route('**/assets/*.js', async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(url, { waitUntil: 'commit' });
      await page.waitForSelector('article h2');
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('h1, input, article, h2, button')) el.server = true;
        const input = document.querySelector('input');
        input.value = 'take';
        input.focus();
      });
      release();
      await page.waitForFunction(() => !document.querySelector('[data-hk], [data-ht], script[data-bs-data]'));
      const state = await page.evaluate(() => ({
        replaced: [...document.querySelectorAll('h1, input, article, h2, button')]
          .filter((el) => !el.server)
          .map((el) => el.localName),
        elements: document.querySelectorAll('article').length,
        typed: document.querySelector('input').value,
        focused: document.activeElement?.localName,
      }));
      assert.deepEqual(state.replaced, [], 'every server element is kept');
      assert.equal(state.typed, 'take', 'what was typed before hydration stays');
      assert.equal(state.elements, 1, 'and the list follows it');
      assert.equal(state.focused, 'input', 'the focus stays');
      // Live afterwards: search and likes.
      await page.fill('input', 'fetched');
      assert.deepEqual(await page.$$eval('h2', (hs) => hs.map((h) => h.textContent)), ['Fetched once']);
      await page.fill('input', '');
      await page.click('article button');
      await page.click('article button');
      assert.equal(await page.textContent('article button'), 'Like (2)');
      assert.deepEqual(api, [], 'the posts came with the page');
      // Back from elsewhere: the browser does not fill in a search that the list knows nothing of.
      await page.fill('input', 'take');
      await page.goto('about:blank');
      await page.goBack();
      await page.waitForFunction(() => !document.querySelector('[data-hk]'));
      await page.waitForTimeout(500);
      const back = await page.evaluate(() => [
        document.querySelector('input').value,
        document.querySelectorAll('article').length,
      ]);
      assert.deepEqual(back, back[0] ? ['take', 1] : ['', 3], 'the search and the list agree');
      assert.deepEqual(errors, []);
      console.log(`PASS  ${type.name()}`);
    } catch (error) {
      failed = true;
      console.log(`FAIL  ${type.name()}: ${error.message}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  // npx starts vite as a child: killing npx alone would leave vite holding this process open.
  process.kill(-server.pid);
}
process.exit(failed ? 1 : 0);
