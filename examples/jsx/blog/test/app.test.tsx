// @vitest-environment happy-dom
// The app in the browser: rendered by itself, with the posts from the API.
import { render } from '@brishstack/web';
import { expect, test, vi } from 'vitest';
import { App } from '../src/app.js';

const posts = [
  { id: 1, title: 'First', body: 'one' },
  { id: 2, title: 'Second', body: 'two' },
];
const settle = () => new Promise((resolve) => setTimeout(resolve));

test('loads the posts, filters them by title, and counts likes', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(posts)));
  const host = document.body.appendChild(document.createElement('main'));
  const dispose = render(() => <App />, host);
  expect(host.textContent).toContain('Loading posts');
  await settle();
  expect(host.querySelectorAll('article')).toHaveLength(2);
  const input = host.querySelector('input')!;
  input.value = 'sec';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  expect([...host.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Second']);
  host.querySelector('button')!.click();
  expect(host.querySelector('button')!.textContent).toBe('Like (1)');
  dispose();
  vi.unstubAllGlobals();
});
