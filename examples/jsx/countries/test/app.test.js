import { afterEach, expect, test, vi } from 'vitest';
import { mount } from '../src/app.tsx';

/** A server under the test's control: each request waits until it is answered. */
function server() {
  const requests = [];
  const ask =
    (kind) =>
    (arg, { signal } = {}) =>
      new Promise((resolve, reject) => {
        const request = { kind, arg, resolve, reject, aborted: false };
        signal?.addEventListener('abort', () => {
          request.aborted = true;
          reject(new DOMException('aborted', 'AbortError'));
        });
        requests.push(request);
      });
  return { requests, api: { search: ask('search'), country: ask('country') } };
}

const later = () => new Promise((resolve) => setTimeout(resolve, 5));
let dispose;
let root;

function start() {
  const made = server();
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root, { api: made.api, delay: 0 });
  return made;
}

afterEach(() => {
  dispose();
  root.remove();
});

const text = (selector) => root.querySelector(selector)?.textContent.trim();
const names = () => [...root.querySelectorAll('li button')].map((button) => button.textContent);

async function type(value) {
  const input = root.querySelector('input');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await later();
}

test('waits for typing to pause, then searches, showing a fallback the first time', async () => {
  const { requests } = start();
  expect(text('.hint')).toBe('Type a country name.');
  await type('an');
  expect(requests.map((request) => request.arg)).toEqual(['an']);
  expect(text('.hint')).toBe('Searching…');
  requests[0].resolve([{ code: 'FR', name: 'France', region: 'Europe' }]);
  await later();
  expect(names()).toEqual(['France']);
});

test('keeps the old results while the next search runs, and drops an answer that came too late', async () => {
  const { requests } = start();
  await type('a');
  requests[0].resolve([{ code: 'CA', name: 'Canada', region: 'Americas' }]);
  await later();
  await type('ab');
  await type('abc');
  expect(requests[1].aborted).toBe(true);
  expect(names()).toEqual(['Canada']);
  expect(root.querySelector('ul').className).toBe('busy');
  requests[2].resolve([]);
  await later();
  expect(text('.hint')).toBe('No country matches.');
});

test('a failed search offers to try again', async () => {
  const { requests } = start();
  await type('error');
  requests[0].reject(new Error('The server is not reachable'));
  await later();
  expect(text('[role=alert]')).toContain('The server is not reachable');
  root.querySelector('[role=alert] button').click();
  expect(requests).toHaveLength(2);
  requests[1].resolve([{ code: 'NO', name: 'Norway', region: 'Europe' }]);
  await later();
  expect(names()).toEqual(['Norway']);
});

test('opens a country, loading its panel and its data when first needed', async () => {
  const { requests } = start();
  await type('swe');
  requests[0].resolve([{ code: 'SE', name: 'Sweden', region: 'Europe' }]);
  await later();
  root.querySelector('li button').click();
  // The panel's code is loaded first, which takes as long as it takes.
  const detail = await vi.waitFor(() => {
    const found = requests.find((request) => request.kind === 'country');
    if (!found) throw new Error('not asked yet');
    return found;
  });
  expect(detail.arg).toBe('SE');
  detail.resolve({ code: 'SE', name: 'Sweden', capital: 'Stockholm', millions: 11 });
  await later();
  expect(text('article h2')).toBe('Sweden');
  expect(root.querySelector('li').className).toBe('selected');
});
