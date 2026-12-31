import { expect, test } from 'vitest';
import { createRoot, effect, signal } from '@brishstack/signals';
import { classList, className, sanitizeUrl, setAttribute, setProp, style } from '../src/index.js';

const XLINK = 'http://www.w3.org/1999/xlink';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K) => document.createElement(tag);

/** URLs that would run script if written to the DOM. */
const DANGEROUS = [
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  '   javascript:alert(1)',
  '\u0001\u0000javascript:alert(1)',
  'java\tscript:alert(1)',
  'jav\nascri\rpt:alert(1)',
  'javascript\t:alert(1)',
  'vbscript:msgbox(1)',
  'VBScript:msgbox(1)',
  'data:text/html,<script>alert(1)</script>',
  'DATA:TEXT/HTML;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  '  da\tta:text/html,<script>alert(1)</script>',
  'data:text/javascript,alert(1)',
  'data:application/xhtml+xml,<html xmlns="http://www.w3.org/1999/xhtml"/>',
  'data:image/svg+xml,<svg onload="alert(1)"/>',
  'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
  'data:image/png+xml,<svg/>',
  'data:,<script>alert(1)</script>',
  'data:',
];

const SAFE = [
  'https://example.com/a?b=c#d',
  'mailto:someone@example.com',
  '/relative/path',
  '../up',
  '#anchor',
  'data:image/png;base64,iVBORw0KGgo=',
  'data:image/jpeg;base64,/9j/4AAQ',
  'data:image/gif;base64,R0lGODlh',
  'data:image/webp;base64,UklGR',
  'data:image/avif;base64,AAAA',
  'data:image/x-icon;base64,AAAB',
  'data:image/bmp;base64,Qk0=',
  'data:image/png;charset=utf-8;base64,iVBORw0KGgo=',
  '/search?q=javascript:',
  '/search?q=data:text/html',
  '',
];

test('null, undefined and false remove the attribute; true sets it empty', () => {
  const node = el('div');
  for (const gone of [null, undefined, false]) {
    setAttribute(node, 'data-x', 'y');
    setAttribute(node, 'data-x', gone);
    expect(node.hasAttribute('data-x')).toBe(false);
  }
  setAttribute(node, 'data-x', true);
  expect(node.getAttribute('data-x')).toBe('');
  setAttribute(node, 'data-x', 0);
  expect(node.getAttribute('data-x')).toBe('0');
});

test('boolean attributes set the property too (checked, disabled)', () => {
  const box = el('input');
  box.type = 'checkbox';
  box.checked = true;
  box.checked = false; // the user toggled it: the attribute alone no longer drives the state
  setAttribute(box, 'checked', true);
  expect(box.checked).toBe(true);
  expect(box.hasAttribute('checked')).toBe(true);
  setAttribute(box, 'checked', false);
  expect(box.checked).toBe(false);
  expect(box.hasAttribute('checked')).toBe(false);

  const button = el('button');
  setAttribute(button, 'disabled', true);
  expect(button.disabled).toBe(true);
  setAttribute(button, 'disabled', null);
  expect(button.disabled).toBe(false);
  expect(button.hasAttribute('disabled')).toBe(false);

  const option = el('option');
  setAttribute(option, 'selected', true);
  expect(option.selected).toBe(true);

  // Enumerated attributes keep their string: draggable="false" is not "draggable".
  const div = el('div');
  setAttribute(div, 'draggable', 'false');
  expect(div.getAttribute('draggable')).toBe('false');
});

test('value and prop: names set properties', () => {
  const input = el('input');
  input.value = 'typed by the user';
  setAttribute(input, 'value', 'next');
  expect(input.value).toBe('next');
  setAttribute(input, 'value', 5);
  expect(input.value).toBe('5');
  setAttribute(input, 'value', null);
  expect(input.value).toBe('');
  expect(input.hasAttribute('value')).toBe(false);

  const area = el('textarea');
  setAttribute(area, 'value', 'text');
  expect(area.value).toBe('text');

  const node = el('div');
  setAttribute(node, 'value', 'v');
  expect(node.getAttribute('value')).toBe('v');

  const data = { a: 1 };
  setAttribute(node, 'prop:payload', data);
  setProp(node, 'other', data);
  expect((node as unknown as { payload: unknown }).payload).toBe(data);
  expect((node as unknown as { other: unknown }).other).toBe(data);
  expect(node.hasAttribute('prop:payload')).toBe(false);
});

test('className sets the class attribute, on SVG too, and removes it when empty', () => {
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  className(circle, 'a b');
  expect(circle.getAttribute('class')).toBe('a b');
  for (const gone of [null, undefined, false, '']) {
    className(circle, 'x');
    className(circle, gone);
    expect(circle.hasAttribute('class')).toBe(false);
  }
});

test('classList toggles only its own keys and keeps others', () => {
  const node = el('div');
  node.className = 'outside off';
  const first = { on: true, later: false, gone: true, off: false };
  node.classList.remove('off');
  classList(node, first);
  expect(node.className).toBe('outside on gone');
  node.classList.add('off');
  const second = { on: false, later: 1 };
  classList(node, second, first);
  // `off` was false before and is not a key now: whoever added it since keeps it.
  expect(node.className).toBe('outside off later');
  classList(node, null, second);
  expect(node.className).toBe('outside off');
  classList(node, undefined);
  expect(node.className).toBe('outside off');
});

test('style object adds, updates and removes keys, including --custom properties', () => {
  const node = el('div');
  node.style.margin = '1px';
  const first = { color: 'red', backgroundColor: 'blue', 'padding-top': '2px', '--gap': '4px' };
  style(node, first);
  expect(node.style.color).toBe('red');
  expect(node.style.backgroundColor).toBe('blue');
  expect(node.style.paddingTop).toBe('2px');
  expect(node.style.getPropertyValue('--gap')).toBe('4px');
  const second = { color: 'green', '--gap': 8, backgroundColor: null };
  style(node, second, first);
  expect(node.style.color).toBe('green');
  expect(node.style.backgroundColor).toBe('');
  expect(node.style.paddingTop).toBe('');
  expect(node.style.getPropertyValue('--gap')).toBe('8');
  style(node, {}, second);
  expect(node.style.color).toBe('');
  expect(node.style.getPropertyValue('--gap')).toBe('');
  expect(node.style.marginTop).toBe('1px');
});

test('style accepts a string, and switches between string, object and nothing', () => {
  const node = el('div');
  style(node, 'color: red; --a: 1');
  expect(node.style.color).toBe('red');
  const next = { width: '3px' };
  style(node, next, 'color: red; --a: 1');
  expect(node.style.color).toBe('');
  expect(node.style.width).toBe('3px');
  style(node, null, next);
  expect(node.hasAttribute('style')).toBe(false);
  style(node, undefined);
  expect(node.hasAttribute('style')).toBe(false);
});

test('URL attributes neutralise javascript:, JaVaScRiPt:, leading spaces, tabs and newlines inside the scheme, and vbscript:; keep https:, mailto:, relative and data:image', () => {
  for (const [tag, name] of [
    ['a', 'href'],
    ['a', 'HREF'],
    ['img', 'src'],
    ['form', 'action'],
    ['button', 'formaction'],
    ['object', 'data'],
  ] as const) {
    for (const url of DANGEROUS) {
      const node = el(tag);
      setAttribute(node, name, url);
      const instead = name === 'src' || name === 'data' ? 'about:blank' : '#';
      expect(node.getAttribute(name), JSON.stringify(url)).toBe(instead);
    }
  }
  for (const url of DANGEROUS) expect(sanitizeUrl(url)).toBe('#');
  for (const url of SAFE) {
    const node = el('a');
    setAttribute(node, 'href', url);
    expect(node.getAttribute('href')).toBe(url);
    expect(sanitizeUrl(url)).toBe(url);
  }
});

test('srcdoc is never set as an attribute; prop:srcdoc is the explicit opt-in', () => {
  const frame = el('iframe');
  for (const name of ['srcdoc', 'srcDoc', 'SRCDOC']) {
    setAttribute(frame, name, '<script>parent.alert(1)</script>');
    expect(frame.attributes).toHaveLength(0);
  }
  setAttribute(frame, 'prop:srcdoc', '<p>trusted</p>');
  expect(frame.srcdoc).toBe('<p>trusted</p>');
});

test('animation values that could write a script URL into href are replaced by #', () => {
  for (const tag of ['animate', 'set']) {
    for (const name of ['to', 'from', 'values', 'VALUES']) {
      for (const value of [...DANGEROUS, '#;javascript:alert(1)', 'a; \n vbscript:x ;b']) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        setAttribute(node, name, value);
        expect(node.getAttribute(name), JSON.stringify(value)).toBe('#');
      }
      for (const value of ['0;1', '#', '#a;#b', 'red']) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        setAttribute(node, name, value);
        expect(node.getAttribute(name)).toBe(value);
      }
    }
  }
});

test('URL values that are not strings are sanitised as the string they become', () => {
  const node = el('a');
  let reads = 0;
  setAttribute(node, 'href', { toString: () => (reads++ ? 'javascript:alert(1)' : 'javascript:alert(2)') });
  expect(node.getAttribute('href')).toBe('#');
  expect(reads).toBe(1);
});

test('URL properties are sanitised too', () => {
  for (const [tag, name] of [
    ['a', 'href'],
    ['iframe', 'src'],
    ['form', 'action'],
    ['button', 'formAction'],
  ] as const) {
    const node = el(tag);
    const instead = name === 'src' ? 'about:blank' : '#';
    setProp(node, name, 'JavaScript:alert(1)');
    expect(node.getAttribute(name)).toBe(instead);
    setAttribute(node, `prop:${name}`, 'java\nscript:alert(1)');
    expect(node.getAttribute(name)).toBe(instead);
  }
});

test('a signal-driven attribute never carries a script URL', () => {
  const link = el('a');
  const [url, setUrl] = signal('/home');
  const dispose = createRoot((d) => {
    effect(() => setAttribute(link, 'href', url()));
    return d;
  });
  expect(link.getAttribute('href')).toBe('/home');
  setUrl(' javascript:alert(1)');
  expect(link.getAttribute('href')).toBe('#');
  expect(link.protocol).not.toBe('javascript:');
  dispose();
});

test('xlink:href is namespaced and sanitised', () => {
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  setAttribute(use, 'xlink:href', '#icon');
  expect(use.getAttributeNS(XLINK, 'href')).toBe('#icon');
  setAttribute(use, 'xlink:href', 'javascript:alert(1)');
  expect(use.getAttributeNS(XLINK, 'href')).toBe('#');
  expect(use.attributes).toHaveLength(1);
  setAttribute(use, 'xlink:href', null);
  expect(use.attributes).toHaveLength(0);
});

test('an attribute named on… is never set as a string', () => {
  const node = el('button');
  for (const name of ['onclick', 'onClick', 'ONERROR', 'onmadeup']) {
    for (const value of ['alert(1)', true, () => {}]) {
      setAttribute(node, name, value);
      expect(node.attributes).toHaveLength(0);
    }
    setProp(node, name, 'alert(1)');
    setAttribute(node, `prop:${name}`, 'alert(1)');
  }
  expect(node.attributes).toHaveLength(0);
  expect(node.onclick).toBe(null);
  expect((node as unknown as Record<string, unknown>).onClick).toBeUndefined();

  const handler = () => {};
  setProp(node, 'onclick', handler);
  expect(node.onclick).toBe(handler);
});

// Chromium and WebKit write the style attribute lazily after a CSSOM change.
test('the style attribute is removed right after a property write', () => {
  const node = el('div');
  node.setAttribute('style', 'color: red');
  node.style.width = '1px';
  setAttribute(node, 'style', null);
  expect(node.hasAttribute('style')).toBe(false);
  style(node, { width: '1px' });
  style(node, null);
  expect(node.hasAttribute('style')).toBe(false);
});

test('a boolean attribute named in any case sets the property too', () => {
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.click();
  setAttribute(box, 'Checked', false);
  expect(box.checked).toBe(false);
  setAttribute(box, 'CHECKED', true);
  expect(box.checked).toBe(true);
  setAttribute(box, 'Disabled', true);
  expect(box.disabled).toBe(true);
});

test('classList ignores inherited enumerable properties on value and prev', () => {
  const node = el('div');
  node.className = 'keep';
  const proto = { inherited: true, keep: true };
  const first = Object.assign(Object.create(proto), { own: true }) as Record<string, unknown>;
  classList(node, first);
  expect(node.className).toBe('keep own');

  const second = Object.create(proto) as Record<string, unknown>;
  classList(node, second, first);
  // `own` was an own key on `first` and is removed; `keep` was only on `proto` and must stay.
  expect(node.className).toBe('keep');
  expect(node.classList.contains('inherited')).toBe(false);
});

test('style ignores inherited enumerable properties on value and prev', () => {
  const node = el('div');
  node.style.margin = '1px';
  const proto = { color: 'red', margin: '1px', '--inherited': '1' };
  const first = Object.assign(Object.create(proto), { width: '10px' }) as Record<string, unknown>;
  style(node, first);
  expect(node.style.width).toBe('10px');
  expect(node.style.color).toBe('');
  expect(node.style.getPropertyValue('--inherited')).toBe('');

  const second = Object.create(proto) as Record<string, unknown>;
  style(node, second, first);
  // `width` was an own key on `first` and is cleared; `margin` was only on `proto` and must stay.
  expect(node.style.width).toBe('');
  expect(node.style.marginTop).toBe('1px');
  expect(node.style.color).toBe('');
});

test('protocol property cannot switch a link to data:', () => {
  const link = el('a');
  link.setAttribute('href', 'https://example.test/');
  setProp(link, 'protocol', 'data');
  setProp(link, 'protocol', 'DATA:');
  expect(link.protocol).toBe('https:');
});
