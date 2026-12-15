// A Node test is a server build: the app renders to a string, as server.mjs serves it.
import { expect, test } from 'vitest';
import { render } from '../src/entry-server.js';

test('renders every post, marked for hydration, with the posts sent along', async () => {
  const html = await render();
  expect(html.match(/<article/g)).toHaveLength(3);
  expect(html).toContain('Rendered on the server');
  expect(html).toContain('data-hk=');
  expect(html).toContain('<script type="application/json" data-bs-data>{"posts":[{"id":1,');
  expect(html).not.toContain('Loading posts');
});
