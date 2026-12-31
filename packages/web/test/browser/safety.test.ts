import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import { html } from '../../src/html/index.js';
import { createRoot } from '@brishstack/signals';
import { Dynamic, render } from '../../src/index.js';
import { spread } from '../../src/index.js';

// What data must never do in a real browser: run script.

const W = window as unknown as { __bsRan?: number | undefined };

afterEach(() => {
  W.__bsRan = undefined;
  vi.restoreAllMocks();
  document.body.textContent = '';
});

const RUN = 'window.__bsRan = (window.__bsRan || 0) + 1';
// An image that fails at once; its handler has run by the time a second, later one has failed.
const PAYLOAD = `<img src="data:," onerror="${RUN}">`;
const settled = () =>
  new Promise<void>((resolve) => {
    const img = new Image();
    img.onerror = () => setTimeout(resolve, 20);
    img.src = 'data:,later';
  });

const add = (tag: string) => document.body.appendChild(document.createElement(tag));

test('the control: the payload and a script element do run when asked for', async () => {
  add('div').innerHTML = PAYLOAD;
  await settled();
  expect(W.__bsRan).toBe(1);
  const script = document.createElement('script');
  script.textContent = RUN;
  document.body.append(script);
  expect(W.__bsRan).toBe(2);
});

test('spreading an untrusted object runs nothing', async () => {
  const json = JSON.stringify({ 'prop:innerHTML': PAYLOAD, 'prop:outerHTML': PAYLOAD, 'prop:srcdoc': PAYLOAD });
  createRoot(() => {
    spread(add('div'), JSON.parse(json));
    spread(add('iframe'), JSON.parse(json));
  });
  render(() => html`<div ...=${JSON.parse(json)}></div>`, add('div'));
  render(() => Dynamic({ component: 'div', ...JSON.parse(json) }), add('div'));
  await settled();
  expect(W.__bsRan).toBeUndefined();
  expect(document.querySelector('img')).toBeNull();
});

test('Dynamic with a script tag name from data runs nothing', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const src = `data:text/javascript,${encodeURIComponent(RUN)}`;
  for (const component of ['script', 'SCRIPT', 'svg:script', 'x:script']) {
    render(() => Dynamic({ component, children: RUN, src, href: src }), add('div'));
    const root = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    render(() => Dynamic({ component, children: RUN, href: src }), root);
  }
  await settled();
  await settled();
  expect(W.__bsRan).toBeUndefined();
  expect(document.querySelector('div > *, svg > *')).toBeNull();
});

test('a spread cannot turn a harmless link into a script URL through its protocol', async () => {
  const props = () => ({ href: 'x:window.__bsRan=1', 'prop:protocol': 'javascript' });
  const host = add('div');
  render(() => html`<a ...=${props()}>spread</a>`, host);
  render(() => Dynamic({ component: 'a', children: 'dynamic', ...props() }), host);
  const direct = add('a') as HTMLAnchorElement;
  direct.setAttribute('href', 'x:window.__bsRan=1');
  for (const protocol of ['javascript', 'JavaScript:', 'java\tscript', 'vbscript']) {
    spread(direct, { 'prop:protocol': protocol });
  }
  // The links are not clicked: a navigation to the unknown `x:` scheme stalls WebKit on Linux.
  const links = [...document.querySelectorAll('a')];
  expect(links.map((a) => a.href)).toEqual(Array(3).fill('x:window.__bsRan=1'));
  // Other protocols are written.
  const link = add('a') as HTMLAnchorElement;
  link.href = 'http://example.test/';
  spread(link, { 'prop:protocol': 'https' });
  expect(link.href).toBe('https://example.test/');
});

test('executable data: URLs are neutralised and run nothing', async () => {
  const htmlUrl = `data:text/html,<script>parent.__bsRan=(parent.__bsRan||0)+1</script>`;
  const svgUrl = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" onload="parent.__bsRan=(parent.__bsRan||0)+1"/>`;
  const jsUrl = `data:text/javascript,${encodeURIComponent(RUN)}`;
  // `#` in a frame is this page: a second copy of the test runner. Under this base it is an empty one.
  const base = document.head.appendChild(document.createElement('base'));
  base.href = URL.createObjectURL(new Blob([], { type: 'text/html' }));
  onTestFinished(() => base.remove());
  const host = add('div');
  render(
    () => html`
      <iframe src=${htmlUrl}></iframe>
      <object data=${svgUrl}></object>
      <a href=${htmlUrl}>link</a>
      <a ...=${{ href: 'x:text/html,<script>alert(1)</script>', 'prop:protocol': 'data' }}>proto</a>
    `,
    host,
  );
  render(() => Dynamic({ component: 'iframe', src: svgUrl }), host);
  render(() => Dynamic({ component: 'a', href: jsUrl, children: 'js' }), host);
  await settled();
  await settled();
  expect(W.__bsRan).toBeUndefined();
  const iframes = [...host.querySelectorAll('iframe')];
  expect(iframes.map((f) => f.getAttribute('src'))).toEqual(['#', '#']);
  expect(host.querySelector('object')?.getAttribute('data')).toBe('#');
  const anchors = [...host.querySelectorAll('a')];
  expect(anchors[0]?.getAttribute('href')).toBe('#');
  expect(anchors[1]?.getAttribute('href')).toBe('x:text/html,<script>alert(1)</script>');
  expect(anchors[2]?.getAttribute('href')).toBe('#');
});
