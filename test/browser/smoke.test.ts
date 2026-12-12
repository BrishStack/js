import { expect, test, vi } from 'vitest';
import { createRoot, signal } from '../../src/index.js';
import { insert, render, template } from '../../src/web/index.js';

test('template clones real elements, SVG and MathML in their namespaces', () => {
  const div = template('<div class="a"><span>hi</span></div>')() as HTMLElement;
  expect(div).toBeInstanceOf(HTMLDivElement);
  expect(div.outerHTML).toBe('<div class="a"><span>hi</span></div>');

  const g = template('<g><circle r="2"></circle></g>', 'svg')() as Element;
  expect(g).toBeInstanceOf(SVGGElement);
  expect(g.firstChild).toBeInstanceOf(SVGCircleElement);

  const mi = template('<mi>x</mi>', 'mathml')() as Element;
  expect(mi.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  expect(mi).toBeInstanceOf(MathMLElement);
});

test('render and insert keep text and element identity in a real browser', () => {
  const container = document.createElement('div');
  document.body.append(container);
  const [label, setLabel] = signal('one');
  const dispose = render(() => {
    const p = template('<p><b></b></p>')() as HTMLElement;
    insert(p, label, p.firstChild);
    return p;
  }, container);
  const text = container.querySelector('p')!.firstChild!;
  expect(container.innerHTML).toBe('<p>one<b></b></p>');
  setLabel('two');
  expect(container.innerHTML).toBe('<p>two<b></b></p>');
  expect(container.querySelector('p')!.firstChild).toBe(text);
  dispose();
  expect(container.childNodes).toHaveLength(0);
  container.remove();
});

test('reordering a list keeps the focused input focused when it does not move', () => {
  const list = document.createElement('ul');
  document.body.append(list);
  const items = Array.from({ length: 4 }, (_, k) => {
    const li = document.createElement('li');
    const input = document.createElement('input');
    input.value = String(k);
    li.append(input);
    return li;
  });
  const [order, setOrder] = signal([0, 1, 2, 3]);
  const dispose = createRoot((d) => {
    insert(list, () => order().map((k) => items[k]!));
    return d;
  });
  const focused = items[0]!.firstChild as HTMLInputElement;
  focused.focus();
  expect(document.activeElement).toBe(focused);
  setOrder([0, 3, 2, 1]); // item 0 stays first; the others are moved around it
  expect(Array.from(list.children)).toEqual([items[0], items[3], items[2], items[1]]);
  expect(document.activeElement).toBe(focused);
  dispose();
  list.remove();
});

test('templates are parsed from TrustedHTML where the browser has Trusted Types', () => {
  const types = (globalThis as { trustedTypes?: { isHTML(value: unknown): boolean } }).trustedTypes;
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
  const written: unknown[] = [];
  const spy = vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function (this: Element, value) {
    written.push(value);
    descriptor.set!.call(this, value);
  });
  try {
    const node = template('<section><em>ok</em></section>')() as HTMLElement;
    expect(node.querySelector('em')!.textContent).toBe('ok');
    expect(written).toHaveLength(1);
    if (types) expect(types.isHTML(written[0])).toBe(true);
    else expect(written[0]).toBe('<section><em>ok</em></section>');
  } finally {
    spy.mockRestore();
  }
});
