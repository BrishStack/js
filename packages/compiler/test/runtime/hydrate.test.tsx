// The same app compiled for the server (imported with `?server`) and for the browser: the browser
// takes over the server's HTML instead of building it again.
import { render } from '@brishstack/web';
import { hydrate } from '@brishstack/web/hydrate';
import { renderToString, renderToStringAsync } from '@brishstack/web/server';
import { afterEach, expect, test } from 'vitest';
import { App, Feed, Profile } from './hydrate-app.js';
// @ts-expect-error: the same module, compiled for the server (see vitest.config.ts).
import { App as ServerApp, Feed as ServerFeed, Profile as ServerProfile } from './hydrate-app.js?server';

type Props = Parameters<typeof App>[0];
const host = document.body.appendChild(document.createElement('div'));
let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  host.textContent = '';
  for (const portal of document.querySelectorAll('[data-bs-portal]')) portal.remove();
});

/** What the browser renders by itself, without the comments that hold insert positions. */
function rendered(props: Props): string {
  const fresh = document.createElement('div');
  const stop = render(() => <App {...props} />, fresh);
  const out = fresh.innerHTML.replace(/<!---->/g, '');
  stop();
  for (const portal of document.querySelectorAll('[data-bs-portal]')) portal.remove();
  return out;
}

const serve = (props: Props) => {
  host.innerHTML = renderToString(() => <ServerApp {...props} />);
};
const page = () => host.innerHTML.replace(/<!---->/g, '');
const props: Props = { name: 'Ada', items: ['a', 'b'] };

test('the server marks templates and the places that change', () => {
  serve(props);
  expect(host.querySelectorAll('[data-hk]').length).toBeGreaterThan(3);
  expect(host.innerHTML).toContain('<!--[-->');
});

test('takes over the server elements, and the page is what the browser would render', () => {
  serve(props);
  const before = [...host.querySelectorAll('main, h1, button, ul, li, b, em, input, textarea, section, span')];
  dispose = hydrate(() => <App {...props} />, host);
  expect(page()).toBe(rendered(props));
  const after = [...host.querySelectorAll('main, h1, button, ul, li, b, em, input, textarea, section, span')];
  expect(after).toHaveLength(before.length);
  after.forEach((el, i) => {
    expect(el).toBe(before[i]);
  });
  expect(host.querySelector('[data-hk], [data-ht]')).toBeNull();
  expect(host.innerHTML).not.toContain('<!--[-->');
});

test('the page is live afterwards', () => {
  serve(props);
  dispose = hydrate(() => <App {...props} />, host);
  const button = host.querySelector('button')!;
  button.click();
  expect(button.textContent).toBe('2');
  expect(host.querySelector('p')!.textContent).toBe('more');
  expect(host.querySelector('span')!.textContent).toBe('20');
});

test('what a user did before it ran stays: a typed value and the focus', () => {
  serve(props);
  const input = host.querySelector('input')!;
  input.value = 'typed';
  input.focus();
  dispose = hydrate(() => <App {...props} />, host);
  expect(host.querySelector('input')).toBe(input);
  expect(input.value).toBe('typed');
  expect(document.activeElement).toBe(input);
});

test('HTML from other data still ends as the browser would render it', () => {
  serve({ name: 'Bo', items: ['x', 'y', 'z'], start: 2 });
  dispose = hydrate(() => <App {...props} />, host);
  expect(page()).toBe(rendered(props));
  host.querySelector('button')!.click();
  expect(host.querySelector('button')!.textContent).toBe('2');
});

test('HTML that is not this app at all is replaced', () => {
  host.innerHTML = '<div data-hk="0"><p data-hk="1">other</p></div><!--[-->x';
  dispose = hydrate(() => <App {...props} />, host);
  expect(page()).toBe(rendered(props));
});

test('a portal renders in the browser only, and takes no server element', () => {
  serve(props);
  dispose = hydrate(() => <App {...props} />, host);
  expect(document.querySelector('[data-bs-portal]')!.innerHTML).toBe('<p class="away">portal</p>');
  expect(host.querySelector('.away')).toBeNull();
});

test('dispose empties the container', () => {
  serve(props);
  hydrate(() => <App {...props} />, host)();
  expect(host.innerHTML).toBe('');
});

test('the page keeps its scroll position', () => {
  const items = Array.from({ length: 300 }, (_, i) => `item ${i}`);
  serve({ name: 'Ada', items });
  window.scrollTo(0, 2000);
  const y = window.scrollY;
  if (!navigator.userAgent.includes('HappyDOM')) expect(y).toBeGreaterThan(0);
  dispose = hydrate(() => <App name="Ada" items={items} />, host);
  expect(window.scrollY).toBe(y);
});

test('a resource with a key is sent with the page: not fetched again, its content taken over', async () => {
  const ada = async () => ({ name: 'Ada' });
  host.innerHTML = await renderToStringAsync(() => <ServerProfile load={ada} key="user" />);
  expect(host.innerHTML).toContain('{"user":{"name":"Ada"}}');
  const heading = host.querySelector('h2');
  let calls = 0;
  const never = () => {
    calls++;
    return new Promise<{ name: string }>(() => {});
  };
  dispose = hydrate(() => <Profile load={never} key="user" />, host);
  expect(calls).toBe(0);
  expect(host.querySelector('h2')).toBe(heading);
  expect(host.innerHTML).toBe('<h2>Ada</h2>');
});

test('a resource without a key is fetched again in the browser', async () => {
  host.innerHTML = await renderToStringAsync(() => <ServerProfile load={async () => ({ name: 'Ada' })} />);
  expect(host.querySelector('script')).toBeNull();
  let calls = 0;
  dispose = hydrate(
    () => (
      <Profile
        load={() => {
          calls++;
          return new Promise(() => {});
        }}
      />
    ),
    host,
  );
  expect(calls).toBe(1);
  expect(host.innerHTML).toBe('<p>loading</p>');
});

test('content that arrived in a later pass on the server is taken over too', async () => {
  host.innerHTML = await renderToStringAsync(() => <ServerFeed load={async () => ['a', 'b']} />);
  const before = [...host.querySelectorAll('section, article, footer')];
  dispose = hydrate(() => <Feed load={() => new Promise(() => {})} />, host);
  const after = [...host.querySelectorAll('section, article, footer')];
  expect(after).toHaveLength(4);
  after.forEach((el, i) => {
    expect(el).toBe(before[i]);
  });
});
