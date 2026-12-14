import { afterEach, expect, test, vi } from 'vitest';
import { setProp, template } from '../../src/web/index.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function spyInnerHTML() {
  // happy-dom defines innerHTML on HTMLTemplateElement.prototype, browsers on Element.prototype.
  let owner: object = document.createElement('template');
  while (!Object.hasOwn(owner, 'innerHTML')) owner = Object.getPrototypeOf(owner);
  const proto = owner as Element;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'innerHTML')!;
  const writes: unknown[] = [];
  vi.spyOn(proto, 'innerHTML', 'set').mockImplementation(function (this: Element, value: string) {
    writes.push(value);
    descriptor.set!.call(this, value);
  });
  return writes;
}

test('template parses once and clones', () => {
  const writes = spyInnerHTML();
  const make = template('<div class="a"><span>hi</span></div>');
  expect(writes).toHaveLength(0); // lazy: nothing is parsed until the first call
  const a = make() as HTMLElement;
  const b = make() as HTMLElement;
  const c = make() as HTMLElement;
  expect(writes).toHaveLength(1);
  expect(a.outerHTML).toBe('<div class="a"><span>hi</span></div>');
  expect(b.outerHTML).toBe(a.outerHTML);
  expect(a).not.toBe(b);
  expect(b).not.toBe(c);
  expect(a.firstChild).not.toBe(b.firstChild);
});

test('a template with several roots clones a fragment of all of them', () => {
  const make = template('<i>a</i><b>b</b>');
  const node = make();
  expect(node.nodeType).toBe(11);
  expect(Array.from(node.childNodes, (n) => (n as Element).tagName)).toEqual(['I', 'B']);
  expect(make()).not.toBe(node);
});

test('svg namespace template creates SVGElement children', () => {
  const make = template('<g><circle r="2"></circle></g>', 'svg');
  const g = make() as Element;
  expect(g.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(g.tagName.toLowerCase()).toBe('g');
  expect(g.firstChild).toBeInstanceOf(SVGElement);
  expect((g.firstChild as Element).namespaceURI).toBe('http://www.w3.org/2000/svg');
});

test('svg namespace template with several roots keeps every root in the svg namespace', () => {
  const node = template('<rect></rect><circle></circle>', 'svg')();
  expect(node.nodeType).toBe(11);
  expect(node.childNodes).toHaveLength(2);
  for (const child of Array.from(node.childNodes)) {
    expect((child as Element).namespaceURI).toBe('http://www.w3.org/2000/svg');
  }
});

// With a mocked platform; real browsers have Trusted Types already (see test/browser/smoke.test.ts).
test.skipIf('trustedTypes' in globalThis)(
  'template parses through a Trusted Types policy named bs when the platform has one',
  async () => {
    vi.resetModules();
    const createHTML = vi.fn((html: string) => html);
    const createPolicy = vi.fn((_name: string, rules: { createHTML: (s: string) => string }) => ({
      createHTML: (s: string) => createHTML(rules.createHTML(s)),
    }));
    vi.stubGlobal('trustedTypes', { createPolicy });
    try {
      const { template: fresh } = await import('../../src/web/index.js');
      fresh('<p>one</p>')();
      fresh('<p>two</p>')();
      expect(createPolicy).toHaveBeenCalledTimes(1);
      expect(createPolicy.mock.calls[0]?.[0]).toBe('bs');
      expect(createHTML.mock.calls.map((call) => call[0])).toEqual(['<p>one</p>', '<p>two</p>']);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test('mathml namespace template lifts its children out of the math wrapper', () => {
  const node = template('<mi>x</mi>', 'mathml')() as Element;
  expect(node.nodeName.toLowerCase()).toBe('mi');
  expect(node.textContent).toBe('x');
});

test('importNode upgrades custom elements before properties are set on them', () => {
  const seen: unknown[] = [];
  customElements.define(
    'x-template-upgrade',
    class extends HTMLElement {
      set value(v: unknown) {
        seen.push(v);
      }
    },
  );
  for (const [markup, find] of [
    ['<x-template-upgrade></x-template-upgrade>', (n: Node) => n],
    ['<div><x-template-upgrade></x-template-upgrade></div>', (n: Node) => n.firstChild!],
    ['<i></i><x-template-upgrade></x-template-upgrade>', (n: Node) => n.lastChild!],
  ] as const) {
    const make = template(markup, undefined, true);
    for (const value of [1, 2]) {
      seen.length = 0;
      const el = find(make()) as Element;
      setProp(el, 'value', value);
      expect(seen, markup).toEqual([value]);
      expect(Object.hasOwn(el, 'value')).toBe(false);
    }
  }
});
