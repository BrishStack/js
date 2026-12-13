import { afterEach, expect, test, vi } from 'vitest';
import {
  type Component,
  createRoot,
  Dynamic,
  mergeProps,
  onCleanup,
  renderEffect,
  render,
  signal,
} from '../../src/index.js';
import { store } from '../../src/store/index.js';
import { spread } from '../../src/web/index.js';

afterEach(() => {
  document.body.textContent = '';
});

function mount<T extends Element = HTMLDivElement>(tag = 'div'): T {
  return document.body.appendChild(document.createElement(tag)) as unknown as T;
}

const rooted = <T>(fn: () => T): [T, () => void] => createRoot((dispose) => [fn(), dispose]);

const fire = (el: EventTarget, type: string) => el.dispatchEvent(new Event(type, { bubbles: true }));

test('each key kind lands where documented', () => {
  const el = mount<HTMLDivElement & { extra?: unknown }>();
  const clicked = vi.fn();
  const custom = vi.fn();
  const scrolled = vi.fn();
  const ref = vi.fn();
  rooted(() =>
    spread(el, {
      class: 'a',
      classList: { b: true, c: false },
      style: { color: 'red' },
      onClick: clicked,
      onScroll: scrolled,
      'on:My-Event': custom,
      'prop:extra': 7,
      'attr:data-x': 'x',
      ref,
      title: 't',
      children: 'hi',
    }),
  );
  expect(el.getAttribute('class')).toBe('a b');
  expect(el.style.color).toBe('red');
  expect(el.extra).toBe(7);
  expect(el.getAttribute('data-x')).toBe('x');
  expect(el.getAttribute('title')).toBe('t');
  expect(el.textContent).toBe('hi');
  expect(ref.mock.calls.map((call) => call[0])).toEqual([el]);
  fire(el, 'click');
  fire(el, 'scroll');
  fire(el, 'My-Event');
  expect([clicked, scrolled, custom].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  expect(el.getAttributeNames().sort()).toEqual(['class', 'data-x', 'style', 'title']);
});

test('className, an object ref and skipChildren', () => {
  const el = mount();
  const ref: { current?: Element } = {};
  rooted(() => spread(el, { className: 'k', ref, children: 'no' }, { skipChildren: true }));
  expect(el.className).toBe('k');
  expect(ref.current).toBe(el);
  expect(el.childNodes.length).toBe(0);
});

test('the security rules of the helpers hold', () => {
  const link = mount<HTMLAnchorElement>('a');
  const form = mount<HTMLFormElement>('form');
  rooted(() => {
    spread(link, {
      href: 'javascript:alert(1)',
      'attr:onclick': 'alert(1)',
      onclick: 'alert(1)',
      innerHTML: '<img>',
    });
    spread(form, { srcdoc: '<p>', 'attr:action': 'javascript:alert(1)' });
  });
  expect(link.getAttribute('href')).toBe('#');
  expect(link.hasAttribute('onclick')).toBe(false);
  expect(link.querySelector('img')).toBeNull();
  expect(form.hasAttribute('srcdoc')).toBe(false);
  expect(form.getAttribute('action')).toBe('#');
});

test('a getter prop updates and removed values are cleared', () => {
  const el = mount<HTMLDivElement & { extra?: unknown }>();
  const [on, setOn] = signal(true);
  const native = vi.fn();
  const clicked = vi.fn();
  const [title, setTitle] = signal('one');
  const full = () => ({
    class: 'a',
    classList: { b: true },
    style: { color: 'red' },
    'data-x': 'x',
    'prop:extra': 1,
    onClick: clicked,
    'on:ping': native,
  });
  const source = () => (on() ? full() : {});
  // A props object whose keys come and go.
  const props = new Proxy({} as Record<string, unknown>, {
    ownKeys: () => ['title', ...Object.keys(source())],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    get: (_, key) => (key === 'title' ? title() : (source() as Record<string | symbol, unknown>)[key]),
  });
  el.style.margin = '1px';
  rooted(() => spread(el, props));
  setTitle('two');
  expect(el.title).toBe('two');
  fire(el, 'click');
  fire(el, 'ping');
  setOn(false);
  expect(el.className).toBe('');
  expect(el.hasAttribute('data-x')).toBe(false);
  expect(el.style.color).toBe('');
  expect(el.style.margin).toBe('1px');
  expect(el.extra ?? null).toBeNull();
  fire(el, 'click');
  fire(el, 'ping');
  expect(clicked).toHaveBeenCalledTimes(1);
  expect(native).toHaveBeenCalledTimes(1);
});

test('style and classList follow a store object changed in place', () => {
  const el = mount();
  const [state, set] = store({ css: { color: 'red' } as Record<string, string>, classes: { a: true } });
  rooted(() =>
    spread(el, {
      get style() {
        return state.css;
      },
      get classList() {
        return state.classes;
      },
    }),
  );
  set('css', 'color', 'blue');
  set('classes', 'a', false);
  expect(el.style.color).toBe('blue');
  expect(el.classList.contains('a')).toBe(false);
});

test('children getters stay live', () => {
  const el = mount();
  const [text, setText] = signal('a');
  rooted(() =>
    spread(el, {
      get children() {
        return text();
      },
    }),
  );
  setText('b');
  expect(el.textContent).toBe('b');
});

test('handlers are not treated as live values', () => {
  const el = mount();
  const [which, setWhich] = signal(0);
  const [title, setTitle] = signal('a');
  const calls: string[] = [];
  let reads = 0;
  const ref = vi.fn();
  const handlers = [0, 1].map((i) => ({ click: () => calls.push(`c${i}`), ping: () => calls.push(`p${i}`) }));
  const [, dispose] = rooted(() =>
    spread(el, {
      get title() {
        reads++;
        return title();
      },
      get onClick() {
        return handlers[which()]!.click;
      },
      get 'on:ping'() {
        return handlers[which()]!.ping;
      },
      get ref() {
        which();
        return ref;
      },
    }),
  );
  setWhich(1);
  expect(reads).toBe(1);
  fire(el, 'click');
  fire(el, 'ping');
  // Another change re-reads them: the new handler replaces the old one.
  setTitle('b');
  fire(el, 'click');
  fire(el, 'ping');
  setTitle('c');
  fire(el, 'ping');
  expect(calls).toEqual(['c0', 'p0', 'c1', 'p1', 'p1']);
  expect(ref).toHaveBeenCalledTimes(1);
  dispose();
  fire(el, 'ping');
  expect(calls.length).toBe(5);
});

test('__proto__ keys in spread props are ignored', () => {
  const el = mount<HTMLDivElement & { polluted?: unknown }>();
  const props = JSON.parse('{"__proto__": {"polluted": 1}, "constructor": "c", "prototype": "p", "id": "i"}');
  rooted(() => spread(el, props));
  expect(el.getAttributeNames()).toEqual(['id']);
  expect(el.polluted).toBeUndefined();
  expect(Object.getPrototypeOf(el)).toBe(HTMLDivElement.prototype);
});

test('Dynamic renders a tag name, then a component, then nothing as component changes, disposing the previous one', () => {
  const host = mount();
  const [component, setComponent] = signal<Component<{ label: string }> | string | null | undefined>('b');
  const [label, setLabel] = signal('x');
  const [tick, setTick] = signal(0);
  const runs = vi.fn();
  const cleaned = vi.fn();
  const First: Component<{ label: string }> = (props) => {
    expect('component' in props).toBe(false);
    renderEffect(() => runs(tick()));
    onCleanup(cleaned);
    const el = document.createElement('i');
    renderEffect(() => {
      el.textContent = props.label;
    });
    return el;
  };
  const dispose = render(
    () =>
      Dynamic(
        mergeProps(
          {
            get component() {
              return component();
            },
          },
          {
            get label() {
              return label();
            },
          },
        ),
      ),
    host,
  );
  expect(host.innerHTML).toBe('<b label="x"></b>');
  setLabel('y');
  expect(host.innerHTML).toBe('<b label="y"></b>');
  const b = host.firstChild as Element;
  setComponent(() => First);
  expect(host.innerHTML).toBe('<i>y</i>');
  // The tag's spread was disposed with it.
  setLabel('z');
  expect(b.getAttribute('label')).toBe('y');
  expect(host.innerHTML).toBe('<i>z</i>');
  setComponent(null);
  expect(host.textContent).toBe('');
  expect(host.children.length).toBe(0);
  expect(cleaned).toHaveBeenCalledTimes(1);
  setTick(1);
  expect(runs).toHaveBeenCalledTimes(1);
  setComponent(undefined);
  expect(host.children.length).toBe(0);
  setComponent('u');
  expect(host.innerHTML).toBe('<u label="z"></u>');
  dispose();
});

test('Dynamic creates SVG tags in the SVG namespace', () => {
  const host = mount();
  render(
    () =>
      Dynamic({
        component: 'svg',
        viewBox: '0 0 1 1',
        children: () => Dynamic({ component: 'circle', class: 'g' }),
      }),
    host,
  );
  const svg = host.firstElementChild!;
  expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(svg.getAttribute('viewBox')).toBe('0 0 1 1');
  const circle = svg.firstElementChild!;
  expect(circle.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(circle.localName).toBe('circle');
  expect(circle.getAttribute('class')).toBe('g');
});

test('prefixed unsafe keys and attr:prop: keys are ignored', () => {
  const el = mount<HTMLDivElement & { pwn?: unknown }>();
  const props: Record<string, unknown> = { 'attr:prop:innerHTML': '<img>', 'attr:prop:title': 't' };
  for (const prefix of ['prop:', 'attr:', 'attr:prop:', 'prop:attr:']) {
    for (const name of ['__proto__', 'constructor', 'prototype']) props[prefix + name] = { pwn: 1 };
  }
  rooted(() => spread(el, props));
  expect(Object.getPrototypeOf(el)).toBe(HTMLDivElement.prototype);
  expect(el.constructor).toBe(HTMLDivElement);
  expect(el.pwn).toBeUndefined();
  expect(el.childNodes.length).toBe(0);
  expect(el.getAttributeNames()).toEqual([]);
});

test('a removed key named like an Object member is cleared, not set to the inherited function', () => {
  const el = mount();
  const [on, setOn] = signal(true);
  const source = (): Record<string, unknown> => (on() ? { valueOf: 'a', toString: 'b' } : {});
  const props = new Proxy({} as Record<string, unknown>, {
    ownKeys: () => Object.keys(source()),
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    get: (_, key) => source()[key as string],
  });
  rooted(() => spread(el, props));
  expect(el.getAttributeNames().sort()).toEqual(['tostring', 'valueof']);
  setOn(false);
  expect(el.getAttributeNames()).toEqual([]);
});

test('Dynamic creates every SVG element in the SVG namespace and keeps HTML tags HTML', () => {
  const create = (component: string) => {
    const host = mount();
    render(() => Dynamic({ component }), host);
    return host.firstElementChild!;
  };
  const svgTags =
    'svg g path circle ellipse line rect polyline polygon text tspan textPath defs use symbol marker mask pattern ' +
    'clipPath linearGradient radialGradient stop image foreignObject switch view desc metadata filter feBlend ' +
    'feColorMatrix feComposite feFlood feGaussianBlur feMerge feMergeNode feOffset feTurbulence';
  for (const tag of svgTags.split(' ')) {
    const el = create(tag);
    expect(el, tag).toBeInstanceOf(SVGElement);
    expect(el.localName).toBe(tag);
  }
  for (const tag of ['div', 'my-el', 'a', 'title', 'style', 'script']) {
    expect(create(tag).namespaceURI, tag).toBe('http://www.w3.org/1999/xhtml');
  }
});
