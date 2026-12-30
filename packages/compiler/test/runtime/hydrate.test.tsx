// The same app compiled for the server (imported with `?server`) and for the browser: the browser
// takes over the server's HTML instead of building it again.
import { Dynamic, render, type Renderable } from '@brishstack/web';
import { hydrate } from '@brishstack/web/hydrate';
import { renderToString, renderToStringAsync } from '@brishstack/web/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App, Feed, Mixed, Opened, type Part, Parts, Profile } from './hydrate-app.js';
// @ts-expect-error: the same module, compiled for the server (see vitest.config.ts).
import * as server from './hydrate-app.js?server';

const { App: ServerApp, Feed: ServerFeed, Mixed: ServerMixed, Opened: ServerOpened } = server;
const { Parts: ServerParts, Profile: ServerProfile } = server;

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

test('the element of a Dynamic stays too, with the focus and what was typed', () => {
  host.innerHTML = renderToString(() => <Dynamic component="input" name="tea" value="a" />);
  const input = host.querySelector('input')!;
  expect(input.value).toBe('a');
  input.focus();
  input.value = 'typed';
  dispose = hydrate(() => <Dynamic component="input" name="tea" value="a" />, host);
  expect(host.querySelector('input')).toBe(input);
  expect(input.value).toBe('typed');
  expect(document.activeElement).toBe(input);
  expect(host.querySelector('[data-hk]')).toBeNull();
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

test('the page keeps its scroll position with the focus in a field out of sight', () => {
  const items = Array.from({ length: 300 }, (_, i) => `item ${i}`);
  serve({ name: 'Ada', items });
  const input = host.querySelector('input')!;
  input.focus({ preventScroll: true });
  window.scrollTo(0, 500);
  const y = window.scrollY;
  dispose = hydrate(() => <App name="Ada" items={items} />, host);
  expect([document.activeElement, window.scrollY]).toEqual([input, y]);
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

/** The HTML without the comments that hold insert positions, and with the attributes in one order. */
function html(place: Element): string {
  const copy = place.cloneNode(true) as Element;
  for (const el of copy.querySelectorAll('*')) {
    const attributes = [...el.attributes].sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const { name } of attributes) el.removeAttribute(name);
    for (const { name, value } of attributes) el.setAttribute(name, value);
  }
  return copy.innerHTML.replace(/<!---->/g, '');
}
/** What `render` makes of it. */
function fresh(code: () => Renderable): string {
  const place = document.createElement('div');
  const stop = render(code, place);
  const out = html(place);
  stop();
  return out;
}
const elements = () => [...host.querySelectorAll('*:not(script)')];
/** The page of the server is taken over: every element stays, and the page is what `render` makes. */
function takeOver(code: () => Renderable, expected = fresh(code)) {
  const before = elements();
  const names = before.map((el) => el.id || el.getAttribute('name'));
  dispose = hydrate(code, host);
  expect(html(host)).toBe(expected);
  const made = elements().filter((el) => !before.includes(el));
  expect(made.map((el) => el.outerHTML)).toEqual([]);
  // Not another one that was given its attributes.
  expect(before.filter((el, i) => (el.id || el.getAttribute('name')) !== names[i])).toEqual([]);
}
const field = <T extends Element = HTMLInputElement>(name: string) => host.querySelector<T>(`[name=${name}]`)!;

describe('elements after a Show or a list with nothing around them', () => {
  const code = (props: Parameters<typeof Mixed>[0]) => {
    host.innerHTML = renderToString(() => <ServerMixed {...props} />);
    return () => <Mixed {...props} />;
  };

  test.each([true, false])('keep their own attributes (shown: %s)', (on) => {
    takeOver(code({ on, items: ['one', 'two'], name: 'Ada' }));
  });

  test('what was typed and chosen stays, also beside text that changes', () => {
    const app = code({ on: true, items: ['one', 'two'], name: 'Ada' });
    const texts = ['one', 'two', 'note', 'long'];
    for (const name of texts) field(name).value = `typed in ${name}`;
    field<HTMLSelectElement>('kind').value = 'c';
    field('agree').checked = true;
    const [, medium] = host.querySelectorAll<HTMLInputElement>('[name=size]');
    medium!.checked = true;
    field('range').value = '80';
    takeOver(app);
    expect(texts.map((name) => field(name).value)).toEqual(texts.map((name) => `typed in ${name}`));
    expect(field<HTMLSelectElement>('kind').value).toBe('c');
    expect([field('agree').checked, medium!.checked]).toEqual([true, true]);
    expect(field('range').value).toBe('80');
  });

  test('the app hears what was entered, once the page is whole', () => {
    const app = code({ on: true, items: ['one'], name: 'Ada' });
    field('one').value = 'typed';
    field<HTMLSelectElement>('kind').value = 'c';
    host.querySelectorAll<HTMLInputElement>('[name=size]')[1]!.checked = true;
    const heard: string[] = [];
    const hear = ({ type, target }: Event) => {
      expect(host.querySelector('#last')).not.toBeNull();
      const { name, value } = target as HTMLInputElement;
      heard.push(`${type} ${name} ${value}`);
    };
    for (const type of ['input', 'change']) host.addEventListener(type, hear);
    takeOver(app);
    for (const type of ['input', 'change']) host.removeEventListener(type, hear);
    const fields = ['one typed', 'kind c', 'size m'];
    expect(heard).toEqual(fields.flatMap((each) => [`input ${each}`, `change ${each}`]));
  });

  test('a page that nobody touched tells the app nothing', () => {
    const app = code({ on: true, items: ['one'], name: 'Ada' });
    const heard = vi.fn();
    for (const type of ['input', 'change']) host.addEventListener(type, heard);
    takeOver(app);
    for (const type of ['input', 'change']) host.removeEventListener(type, heard);
    expect(heard).not.toHaveBeenCalled();
  });

  test('a view that throws leaves nothing behind for the next one', () => {
    const app = code({ on: true, items: [] });
    const boom = () => {
      throw new Error('boom');
    };
    expect(() => hydrate(boom, host)).toThrow('boom');
    dispose = render(app, host);
    expect(html(host)).toBe(fresh(app));
  });

  test('what someone opened stays open, and a custom element keeps what it wrote itself', () => {
    host.innerHTML = renderToString(() => <ServerOpened />);
    host.querySelector('details')!.open = true;
    const own = host.querySelector('x-own')!;
    for (const name of ['role', 'class', 'style']) own.setAttribute(name, name === 'style' ? 'color: red' : 'note');
    dispose = hydrate(() => <Opened />, host);
    expect(host.querySelector('details')!.open).toBe(true);
    expect(host.querySelector('x-own')).toBe(own);
    expect(['role', 'class', 'style'].map((name) => own.hasAttribute(name))).toEqual([true, true, true]);
  });

  test('the focus stays, with what is selected', () => {
    const app = code({ on: true, items: [], name: 'Ada' });
    const note = field('note');
    note.value = 'a long text';
    note.focus();
    note.setSelectionRange(2, 6, 'backward');
    takeOver(app);
    expect(document.activeElement).toBe(note);
    expect([note.selectionStart, note.selectionEnd, note.selectionDirection]).toEqual([2, 6, 'backward']);
  });

  test('an attribute that only the server had goes', () => {
    code({ on: true, items: ['one'], name: 'Ada' });
    const second = host.querySelector('#second')!;
    second.setAttribute('title', 'server');
    second.className = 'server';
    second.setAttribute('style', 'color: red');
    second.removeAttribute('lang');
    const app = () => <Mixed on items={['one']} name="Ada" />;
    dispose = hydrate(app, host);
    expect(host.querySelector('#second')).toBe(second);
    expect(html(host)).toBe(fresh(app));
  });

  test('a field with a name keeps what was typed, also when its id is another in the browser', () => {
    const app = code({ on: true, items: [] });
    field('note').id = 'made-on-the-server';
    field('note').value = 'typed';
    dispose = hydrate(app, host);
    expect(field('note').value).toBe('typed');
  });

  test('what was typed never ends in another field', () => {
    code({ on: false, items: ['user', 'password'] });
    field('user').value = 'Ada';
    field('password').value = 'secret';
    dispose = hydrate(() => <Mixed on={false} items={['password', 'user']} />, host);
    expect([field('user').value, field('password').value]).toEqual(['', '']);
  });
});

/** The same numbers for the same seed, so that a failure can be tried again. */
function random(seed: number) {
  let n = seed;
  return (max: number) => {
    n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff;
    return (n >> 8) % max;
  };
}
const KINDS = [
  ...['text', 'field', 'leaf', 'held', 'show', 'wrap', 'mixed', 'spread', 'fragment', 'list', 'frame'],
  ...['tag', 'tagField'],
];
function parts(pick: (max: number) => number, kinds = KINDS) {
  let id = 0;
  const some = (depth: number): Part[] =>
    Array.from({ length: pick(4) }, () => {
      const kind = kinds[pick(depth ? kinds.length : 4)];
      const name = `${kind}${id++}`;
      if (kind === 'text') return { kind, text: `text ${id}` };
      const title = pick(2) ? `title ${id}` : undefined;
      if (kind === 'show') return { kind, id: name, on: !!pick(2), parts: some(depth - 1), other: some(depth - 1) };
      return { kind, id: name, title, parts: depth ? some(depth - 1) : [] } as unknown as Part;
    });
  return [...some(3), ...some(3)];
}

test('random pages are taken over whole, with what was typed in them', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const app = parts(random(seed));
    host.innerHTML = renderToString(() => <ServerParts parts={app} />);
    const typed = [...host.querySelectorAll('input')];
    for (const input of typed) input.value = `typed in ${input.name}`;
    try {
      takeOver(() => <Parts parts={app} />);
      for (const input of typed) expect(input.value).toBe(`typed in ${input.name}`);
    } catch (error) {
      throw new Error(`seed ${seed}: ${JSON.stringify(app)}`, { cause: error });
    }
    dispose!();
  }
});

/** Hydrates random pages whose resources settle one after another. */
async function manyPasses(kinds: string[], check: (code: () => Renderable, expected: string) => void) {
  for (let seed = 1; seed <= 60; seed++) {
    const pick = random(seed);
    const app = parts(pick, kinds);
    const load = async (id: string) => {
      for (let i = pick(6); i > 0; i--) await new Promise((done) => setTimeout(done));
      return `loaded ${id}`;
    };
    host.innerHTML = await renderToStringAsync(() => <ServerParts parts={app} load={load} />);

    // The same page with everything there from the start.
    const place = document.createElement('div');
    const stop = render(() => <Parts parts={app} load={async (id) => `loaded ${id}`} />, place);
    await new Promise((done) => setTimeout(done));
    const expected = html(place);
    stop();
    for (const input of host.querySelectorAll('input')) input.value = `typed in ${input.name}`;
    try {
      check(() => <Parts parts={app} load={() => new Promise(() => {})} />, expected);
      for (const input of host.querySelectorAll('input')) expect(['', `typed in ${input.name}`]).toContain(input.value);
    } catch (error) {
      throw new Error(`seed ${seed}: ${JSON.stringify(app)}`, { cause: error });
    }
    dispose!();
  }
}

test('random pages that arrived in many passes are taken over whole', () =>
  manyPasses([...KINDS, 'wait', 'wait', 'scope'], takeOver));

test('and with nothing around what arrives', () => manyPasses([...KINDS, 'bare', 'bare'], takeOver));
