import { afterEach, expect, test, vi } from 'vitest';
import { html } from '../../src/html/index.js';
import { createRoot, Dynamic, render } from '../../src/index.js';
import { spread } from '../../src/web/index.js';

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
