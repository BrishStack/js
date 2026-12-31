// Runs in plain Node: no `document`, no `window`. Server rendering must not need them.
import {
  createContext,
  effect,
  For,
  onMount,
  renderEffect,
  Show,
  signal,
  Switch,
  Match,
  useContext,
} from '@brishstack/js';
import { ErrorBoundary, lazy, resource, Suspense } from '@brishstack/js/async';
import { Dynamic, Portal } from '@brishstack/web';
import { html, svg } from '@brishstack/web/html';
import { renderToStream, renderToString, renderToStringAsync, ssr, ssrRawText } from '@brishstack/web/server';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

test('there is no DOM here', () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
});

test('renders markup, escaping text and attribute values', () => {
  const [name] = signal('<Ada & "Bo">');
  const out = renderToString(() => html`<p class=${() => 'a"b'} title=${name}>Hi ${name}, ${() => 1 + 1}!</p>`);
  expect(out).toBe('<p class="a&quot;b" title="&lt;Ada &amp; &quot;Bo&quot;&gt;">Hi &lt;Ada &amp; "Bo"&gt;, 2!</p>');
});

test('writes attributes as the browser helpers would', () => {
  const out = renderToString(
    () => html`<a
      href=${'javascript:alert(1)'}
      hidden=${true}
      inert=${false}
      title=${null}
      data-n=${3}
      onClick=${() => {}}
      on:custom=${() => {}}
      ref=${() => {}}
      prop:value=${'x'}
      attr:aria-label=${'Close'}
      classList=${{ on: true, off: false }}
      style=${{ color: 'red', '--gap': '2px', top: false }}
    >x</a>`,
  );
  expect(out).toBe('<a href="#" hidden data-n="3" aria-label="Close" class="on" style="color:red;--gap:2px">x</a>');
});

test('a blocked address of a frame or an object loads nothing, not the page itself', () => {
  const url = 'javascript:alert(1)';
  const out = renderToString(() => html`<iframe src=${url}></iframe><object data=${url}></object>`);
  expect(out).toBe('<iframe src="about:blank"></iframe><object data="about:blank"></object>');
});

test('spreads an object of props, leaving out handlers and markup sinks', () => {
  const props = { id: 'x', class: 'c', onClick: () => {}, 'prop:innerHTML': '<b>no</b>', disabled: true };
  expect(renderToString(() => html`<button ...=${props}>go</button>`)).toBe(
    '<button id="x" class="c" disabled>go</button>',
  );
});

test('nests templates, lists and control flow', () => {
  const [items] = signal(['a', '<b>']);
  const out = renderToString(
    () => html`<ul>${For({ each: items(), children: (item: string) => html`<li>${item}</li>` })}</ul>
      ${Show({ when: true, fallback: 'no', children: html`<p>yes</p>` })}
      ${Switch({
        get children() {
          return [Match({ when: false, children: 'one' }), Match({ when: true, children: 'two' })];
        },
      })}`,
  );
  expect(out.replace(/\s+/g, ' ')).toBe('<ul><li>a</li><li>&lt;b&gt;</li></ul> <p>yes</p> two');
});

test('reads context, runs memos and render effects, and never effects or onMount', () => {
  const Theme = createContext('light');
  const ran: string[] = [];
  const Read = () => {
    effect(() => {
      ran.push('effect');
    });
    onMount(() => {
      ran.push('mount');
    });
    renderEffect(() => ran.push('render effect'));
    return html`<i>${useContext(Theme)}</i>`;
  };
  const out = renderToString(() =>
    Theme.Provider({
      value: 'dark',
      get children() {
        return Read();
      },
    }),
  );
  expect([out, ran]).toEqual(['<i>dark</i>', ['render effect']]);
});

test('text in a textarea or title is escaped as text', () => {
  expect(renderToString(() => html`<textarea>${'</textarea><script>'}</textarea>`)).toBe(
    '<textarea>&lt;/textarea&gt;&lt;script&gt;</textarea>',
  );
});

test('a portal renders nothing on the server; Dynamic renders its element or component', () => {
  const Label = (props: { text: string }) => html`<b>${props.text}</b>`;
  const out = renderToString(
    () => html`<div>
      ${Portal({ children: html`<p>away</p>` })}
      ${Dynamic({ component: 'section', id: 's', onClick: () => {}, children: 'inside' })}
      ${Dynamic({ component: Label, text: 'hi' })}
      ${Dynamic({ component: 'br' })}
    </div>`,
    { hydrate: false },
  );
  expect(out.replace(/\s+/g, '')).toBe('<div><sectionid="s">inside</section><b>hi</b><br></div>');
});

test('Dynamic makes its children once, marks its element, and writes what a field holds', () => {
  let made = 0;
  const Child = () => html`<i>${++made}</i>`;
  const draw = (component: string, props: object) =>
    renderToString(() => Dynamic(Object.assign(props, { component }) as never));
  expect(
    draw('p', {
      get children() {
        return Child();
      },
    }),
  ).toBe('<p data-hk="0" data-ht><i>1</i></p>');
  expect(made).toBe(1);
  expect(draw('input', { type: 'checkbox', 'prop:value': 'a"b', 'prop:checked': true, 'prop:x': 1 })).toBe(
    '<input data-hk="0" type="checkbox" value="a&quot;b" checked>',
  );
  expect(draw('textarea', { value: '</textarea>' })).toBe('<textarea data-hk="0" data-ht>&lt;/textarea&gt;</textarea>');
});

test('the async render waits for resources, also lazy ones, and shows what they loaded', async () => {
  const Panel = lazy(async () => ({ default: () => html`<em>lazy</em>` }));
  const Part = () => {
    const [user] = resource(async () => ({ name: 'Ada' }));
    return html`<p>${() => user()?.name}</p>`;
  };
  const out = await renderToStringAsync(() =>
    Suspense({
      fallback: 'loading',
      get children() {
        return html`${Part()}${Panel({})}`;
      },
    }),
  );
  expect(out).toBe('<p>Ada</p><em>lazy</em>');
  // The synchronous render shows the fallback.
  expect(
    renderToString(() =>
      Suspense({
        fallback: 'loading',
        get children() {
          return Part();
        },
      }),
    ),
  ).toBe('loading');
});

test('a failed resource shows the error boundary', async () => {
  const Part = () => {
    const [data] = resource(async () => {
      throw new Error('down');
    });
    return html`<p>${() => data()}</p>`;
  };
  const out = await renderToStringAsync(() =>
    ErrorBoundary({
      fallback: (error: unknown) => html`<p role="alert">${(error as Error).message}</p>`,
      get children() {
        return Suspense({
          fallback: '…',
          get children() {
            return Part();
          },
        });
      },
    }),
  );
  expect(out).toBe('<p role="alert">down</p>');
});

test('renders running at the same time do not mix', async () => {
  const page = (name: string, ms: number) => () => {
    const [value] = resource(() => new Promise<string>((done) => setTimeout(() => done(name), ms)));
    return Suspense({
      fallback: '…',
      get children() {
        return html`<b>${() => value()}</b>`;
      },
    });
  };
  const [a, b] = await Promise.all([renderToStringAsync(page('A', 20)), renderToStringAsync(page('B', 5))]);
  expect([a, b]).toEqual(['<b>A</b>', '<b>B</b>']);
});

test('leaves the browser behaviour alone once it is done', () => {
  renderToString(() => html`<p></p>`);
  const ran: string[] = [];
  const stop = effect(() => ran.push('effect'));
  stop();
  expect(ran).toEqual(['effect']);
});

test('mixes fixed text and slots in one attribute, quoted or not', () => {
  const [on] = signal(true);
  expect(renderToString(() => html`<p class="a ${() => (on() ? 'b' : '')} c" id=${'x'} data-x=${'1 2'}>t</p>`)).toBe(
    '<p class="a b c" id="x" data-x="1 2">t</p>',
  );
});

test('renders svg and mathml templates as written', () => {
  expect(renderToString(() => svg`<circle r=${4} />`)).toBe('<circle r="4" />');
  expect(renderToString(() => html`<svg viewBox="0 0 2 2"><path d=${'M0 0'}></path></svg>`)).toBe(
    '<svg viewBox="0 0 2 2"><path d="M0 0"></path></svg>',
  );
});

test('keeps whitespace in text and in fixed attribute values', () => {
  expect(renderToString(() => html`<pre title="a  b">  ${'x'}  y</pre>`)).toBe('<pre title="a  b">  x  y</pre>');
});

test('an effect made on the server can be stopped, and does nothing', () => {
  let stop: (() => void) | undefined;
  renderToString(() => {
    stop = effect(() => {});
    return null;
  });
  expect(() => stop!()).not.toThrow();
});

test('refuses a script from Dynamic, as the browser does, and renders nothing for no component', () => {
  const out = renderToString(
    () =>
      html`${Dynamic({ component: 'script', children: 'alert(1)' })}${Dynamic({ component: null })}${Dynamic({
        component: 'svg:script',
      })}`,
  );
  expect(out).toBe('');
});

test('writes className and camelCase styles, and neutralises script URLs in animation values', () => {
  const out = renderToString(
    () =>
      html`<svg><set to=${'javascript:alert(1)'} values=${'a;b'}></set><g className=${'k'} style=${{
        fontSize: '2px',
        gap: '',
      }} classList=${{ off: false }}></g></svg>`,
  );
  expect(out).toBe('<svg><set to="#" values="a;b"></set><g class="k" style="font-size:2px"></g></svg>');
});

test('gives up waiting after the timeout and renders what is there', async () => {
  const Part = () => {
    const [value] = resource(() => new Promise<string>(() => {}));
    return html`<b>${() => value()}</b>`;
  };
  const started = Date.now();
  const out = await renderToStringAsync(
    () =>
      Suspense({
        fallback: 'still loading',
        get children() {
          return Part();
        },
      }),
    {
      timeout: 30,
    },
  );
  expect(out).toBe('still loading');
  expect(Date.now() - started).toBeLessThan(1000);
});

test('sends the values of resources with a key, as JSON no text can break out of', async () => {
  const Part = () => {
    const [note] = resource(async () => '</script><script>alert(1)</script>', { key: 'note' });
    const [other] = resource(async () => 'not sent');
    return html`<p>${() => note()}${() => other()}</p>`;
  };
  const out = await renderToStringAsync(() => Suspense({ fallback: '…', children: Part() as never }));
  expect(out).toContain(
    '<script type="application/json" data-bs-data>{"note":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}</script>',
  );
  expect(out).not.toContain('not sent"');
  expect(renderToString(() => html`<p>plain</p>`)).toBe('<p>plain</p>');
});

test('renderToString with hydrate: true stamps data-hk (and data-ht for single dynamic slots) on html templates', () => {
  const [name] = signal('Ada');
  expect(renderToString(() => html`<p>static</p>`, { hydrate: true })).toBe('<p data-hk="0">static</p>');
  expect(renderToString(() => html`<h1>${name}</h1>`, { hydrate: true })).toBe('<h1 data-hk="0" data-ht>Ada</h1>');
});

test('renderToStream flushes sync markup in one chunk when nothing is pending', async () => {
  const stream = renderToStream(() => html`<p>hello</p>`);
  const reader = stream.getReader();
  const chunks: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  expect(chunks).toEqual(['<p>hello</p>']);
});

test('renderToStream flushes the Suspense fallback shell immediately, then streams resolved content', async () => {
  const Part = () => {
    const [data] = resource(
      async () => {
        await new Promise((r) => setTimeout(r, 15));
        return 'loaded!';
      },
      { key: 'stream-data' },
    );
    return html`<p>${() => data()}</p>`;
  };
  const stream = renderToStream(() =>
    Suspense({
      fallback: html`<span>loading…</span>`,
      get children() {
        return Part();
      },
    }),
  );
  const reader = stream.getReader();
  const chunks: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  expect(chunks.length).toBe(2);
  expect(chunks[0]).toContain('<span>loading…</span>');
  expect(chunks[0]).toContain('<!--bs:s:');
  expect(chunks[1]).toContain('<template data-bs-stream=');
  expect(chunks[1]).toContain('<p>loaded!</p>');
  expect(chunks[1]).toContain('"stream-data":"loaded!"');
});

// ssrRawText returns server markup, which the public Renderable type does not list.
const raw = (value: unknown) => () => ssrRawText(value) as never;

test('ssrRawText joins arrays, drops null and booleans, and defuses a closing style or script tag', () => {
  expect(renderToString(raw(['a{', null, true, false, ['b', 1], '}']))).toBe('a{b1}');
  expect(renderToString(raw(undefined))).toBe('');
  expect(renderToString(raw('x</style><b>y</SCRIPT>'))).toBe('x<\\/style><b>y<\\/SCRIPT>');
});

const never = () =>
  Suspense({
    fallback: html`<span>wait</span>`,
    get children() {
      const [data] = resource(() => new Promise<string>(() => {}), { key: 'never' });
      return html`<p>${() => data()}</p>`;
    },
  });

test('renderToStream gives up on resources that outlive the timeout and swaps in what it has', async () => {
  const reader = renderToStream(never, { timeout: 20 }).getReader();
  const chunks: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  expect(chunks.length).toBe(2);
  expect(chunks[1]).toContain('<template data-bs-stream=');
});

test('renderToStream errors the stream when the component throws', async () => {
  const reader = renderToStream(() => {
    throw new Error('boom');
  }).getReader();
  await expect(reader.read()).rejects.toThrow('boom');
});

test('renderToStream stops quietly when the reader cancels mid-flight', async () => {
  const reader = renderToStream(never, { timeout: 5_000 }).getReader();
  const first = await reader.read();
  expect(first.value).toContain('<span>wait</span>');
  await reader.cancel();
  expect((await reader.read()).done).toBe(true);
});

test('a template made outside a render is not kept', async () => {
  setFlagsFromString('--expose_gc');
  const made = new WeakRef(ssr(['<p', '>', '</p>'])('text'));
  await new Promise((done) => setTimeout(done));
  runInNewContext('gc')();
  expect(made.deref()).toBeUndefined();
});

test('a literal with an invalid escape gives the same error as in the browser', () => {
  const error = new SyntaxError('@brishstack/js: html: invalid escape sequence in the template (such as \\u or \\01)');
  expect(() => renderToString(() => html`<p>\u</p>`)).toThrow(error);
  expect(() => renderToString(() => html`<p>\01 ${1}</p>`)).toThrow(error);
});

test('html and svg not called as tagged templates give the same error as in the browser', () => {
  const error = new TypeError('@brishstack/js: html must be called as a tagged template');
  const withRaw = Object.assign(['<b>x</b>'], { raw: ['<b>x</b>'] });
  for (const tag of [html, svg]) {
    for (const forged of ['<p>', ['<b>x</b>'], withRaw]) {
      expect(() => renderToString(() => tag(forged as unknown as TemplateStringsArray))).toThrow(error);
    }
  }
});
