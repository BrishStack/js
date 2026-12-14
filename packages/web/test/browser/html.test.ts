import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { html, mathml } from '../../src/html/index.js';
import { For } from '@brishstack/js';
import { render } from '../../src/index.js';
import { signal } from '@brishstack/signals';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.textContent = '';
});

// What html-csp-fixture.ts puts on the iframe's window: the iframe realm's copy of the library.
type Library = { html: typeof html; For: typeof For; render: typeof render; signal: typeof signal };

/** An iframe under a strict policy, with the library loaded inside it; fails after `ms`. */
async function strictFrame(
  ms = 8000,
): Promise<{ win: Window & { bs: Library; violations: string[] }; frame: HTMLIFrameElement }> {
  const frame = document.createElement('iframe');
  const src = new URL('./html-csp-fixture.ts', import.meta.url).href;
  // Firefox does not match a srcdoc document's inherited origin with 'self': the origin is named too.
  // The policy stays strict: no 'unsafe-inline', no 'unsafe-eval', and TrustedHTML for every markup sink.
  frame.srcdoc =
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
    `script-src 'self' ${location.origin}; require-trusted-types-for 'script'; trusted-types bs">` +
    `<script type="module" src="${src}"></script><body></body>`;
  const loaded = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the strict iframe did not load')), ms);
    frame.addEventListener('load', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  document.body.append(frame);
  await loaded;
  const win = frame.contentWindow as Window & { bs: Library; violations: string[] };
  // A module may still be running after `load` in some engines: wait for it, with the same limit.
  const start = Date.now();
  while (!win.bs) {
    if (Date.now() - start > ms) throw new Error('the library did not load in the strict iframe');
    await new Promise((r) => setTimeout(r, 20));
  }
  return { win, frame };
}

test('no eval or new Function is used', { timeout: 15000 }, async () => {
  const { win } = await strictFrame();
  const { html, For, render, signal } = win.bs;
  const box = win.document.body;
  const [count, setCount] = signal(1);
  const [list, setList] = signal(['a', 'b']);
  const stop = render(
    () =>
      html`<button class="b ${count}" onClick=${() => setCount(count() + 1)} title=${'"><img src=x>'}>${count}</button>${For(
        {
          get each() {
            return list();
          },
          children: (x: string) => html`<i>${x}</i>${() => count()}`,
        },
      )}<textarea>${'</textarea><b>'}</textarea>`,
    box,
  );
  const button = box.querySelector('button')!;
  button.click();
  setList(['b', 'a', 'c']);
  expect(button.textContent).toBe('2');
  expect(button.className).toBe('b 2');
  expect(Array.from(box.querySelectorAll('i'), (i) => i.textContent)).toEqual(['b', 'a', 'c']);
  expect(box.querySelector('textarea')!.value).toBe('</textarea><b>');
  expect(box.querySelectorAll('img, b')).toHaveLength(0);
  // Violation reports are queued as tasks.
  await new Promise((r) => setTimeout(r, 50));
  expect(win.violations).toEqual([]);
  stop();

  // The policy is enforced: code from strings is blocked, and so is markup that is not TrustedHTML
  // where the browser has Trusted Types.
  expect(() => (win as unknown as { eval(code: string): unknown }).eval('1')).toThrow();
  expect(() => new (win as unknown as { Function: FunctionConstructor }).Function('return 1')).toThrow();
  if ('trustedTypes' in win) {
    expect(() => {
      win.document.createElement('div').innerHTML = '<b>x</b>';
      // The iframe's own TypeError (another realm), with each engine's message.
    }).toThrow(/TrustedHTML|Sink type/);
  }
});

test('MathML content is created in the MathML namespace', () => {
  const mi = mathml`<mi>${'x'}</mi>` as Element;
  expect(mi.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  const math = html`<math><mi>${'y'}</mi></math>` as Element;
  expect(math.firstElementChild!.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
});

test('a slot inside a nested template element throws', () => {
  expect(() => html`<template><b>${'x'}</b></template>`).toThrow(/@brishstack\/js: html/);
});

test('a delegated handler from an html template runs on a real click', async () => {
  const [n, setN] = signal(0);
  dispose = render(() => html`<button onClick=${() => setN(n() + 1)}>${n}</button>`, document.body);
  const button = document.querySelector('button')!;
  await userEvent.click(button);
  await userEvent.click(button);
  expect(button.textContent).toBe('2');
  expect(button.hasAttribute('onclick')).toBe(false);
});

// mulberry32: a small seeded generator, so a failing seed can be replayed.
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('randomised multi-root html rows in For match a model', { timeout: 30000 }, () => {
  for (let seed = 1; seed <= 150; seed++) {
    const next = random(seed);
    const pick = <T>(items: readonly T[]) => items[Math.floor(next() * items.length)]!;
    const [list, setList] = signal<string[]>([]);
    const [suffix, setSuffix] = signal('');
    const [marked, setMarked] = signal<string | null>(null);
    const box = document.body.appendChild(document.createElement('div'));
    const bold = new Map<string, Element>();
    dispose = render(
      () =>
        html`<p>${For({
          get each() {
            return list();
          },
          fallback: html`<em>none</em>`,
          children: (x: string) =>
            html`<b>${x}</b>${() => x + suffix()}${() => (marked() === x ? html`<u>${x}</u><s></s>` : null)}<i></i>`,
        })}</p>`,
      box,
    );
    const p = box.firstChild as HTMLElement;
    const keys = 'abcdefgh'.split('');
    for (let step = 0; step < 25; step++) {
      const op = pick(['set', 'shuffle', 'remove', 'insert', 'suffix', 'mark'] as const);
      const current = list();
      if (op === 'set') setList(keys.filter(() => next() < 0.5));
      else if (op === 'shuffle') setList([...current].sort(() => next() - 0.5));
      else if (op === 'remove') setList(current.filter(() => next() < 0.7));
      else if (op === 'insert') {
        const missing = keys.filter((k) => !current.includes(k));
        if (missing.length) {
          const copy = [...current];
          copy.splice(Math.floor(next() * (copy.length + 1)), 0, pick(missing));
          setList(copy);
        }
      } else if (op === 'suffix') setSuffix(pick(['', '!', '?']));
      else setMarked(next() < 0.3 ? null : pick(keys));
      const model = list().length
        ? list()
            .map((x) => `<b>${x}</b>${x}${suffix()}${marked() === x ? `<u>${x}</u><s></s>` : ''}<i></i>`)
            .join('')
        : '<em>none</em>';
      const actual = p.innerHTML.replaceAll('<!---->', '');
      if (actual !== model) throw new Error(`seed ${seed}, step ${step} (${op}): ${actual} !== ${model}`);
      // A row that stayed keeps its nodes.
      const shown = new Map(Array.from(p.querySelectorAll('b'), (b) => [b.textContent!, b] as const));
      for (const [key, node] of bold) {
        if (shown.has(key) && shown.get(key) !== node)
          throw new Error(`seed ${seed}, step ${step}: row ${key} was re-created`);
      }
      bold.clear();
      for (const [key, node] of shown) bold.set(key, node);
    }
    dispose();
    dispose = undefined;
    box.remove();
  }
});
