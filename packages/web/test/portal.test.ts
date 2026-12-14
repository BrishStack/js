import { afterEach, expect, test } from 'vitest';
import { createContext, type Renderable, Show } from '@brishstack/js';
import { createRoot, signal, useContext } from '@brishstack/signals';
import { Portal, render } from '../src/index.js';
import { addEventListener, createComponent, delegateEvents } from '../src/index.js';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.textContent = '';
});

function mount(code: () => Renderable): HTMLElement {
  const box = document.body.appendChild(document.createElement('div'));
  dispose = render(code, box);
  return box;
}

function el(tag: string, content?: Renderable): HTMLElement {
  const node = document.createElement(tag);
  if (typeof content === 'string') node.textContent = content;
  else if (content) node.append(content as Node);
  return node;
}

function fire(node: Node, type = 'click'): void {
  node.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
}

const portals = () => Array.from(document.querySelectorAll('[data-bs-portal]'));

test('renders into the body by default and is removed on dispose', () => {
  const box = mount(() => createComponent(Portal, { children: 'hi' }));
  const [wrapper] = portals();
  expect(wrapper!.tagName).toBe('DIV');
  expect(wrapper!.parentNode).toBe(document.body);
  expect(wrapper!.textContent).toBe('hi');
  expect(box.textContent).toBe('');
  dispose!();
  dispose = undefined;
  expect(portals()).toEqual([]);
});

test('renders into mount, keeps reactive children live and goes away with its branch', () => {
  const target = document.body.appendChild(document.createElement('section'));
  const [open, setOpen] = signal(true);
  const [name, setName] = signal('a');
  mount(() =>
    createComponent(Show<boolean>, {
      get when() {
        return open();
      },
      get children() {
        return createComponent(Portal, { mount: target, children: ['x', () => name()] });
      },
    }),
  );
  expect(target.textContent).toBe('xa');
  setName('b');
  expect(target.textContent).toBe('xb');
  setOpen(false);
  expect(target.childNodes.length).toBe(0);
  setOpen(true);
  expect(target.textContent).toBe('xb');
});

test('context from the component tree is visible inside', () => {
  const Theme = createContext('light');
  mount(
    () =>
      Theme.Provider({
        value: 'dark',
        get children() {
          return createComponent(Portal, {
            get children() {
              return el('p', useContext(Theme));
            },
          });
        },
      }) as Renderable,
  );
  expect(portals()[0]!.textContent).toBe('dark');
});

test('changing mount moves the content', () => {
  const a = document.body.appendChild(document.createElement('div'));
  const b = document.body.appendChild(document.createElement('div'));
  const [target, setTarget] = signal<Node | undefined>(a);
  const content = el('p', 'x');
  mount(() =>
    createComponent(Portal, {
      get mount() {
        return target();
      },
      children: content,
    }),
  );
  expect(a.firstChild!.firstChild).toBe(content);
  setTarget(b);
  expect(a.childNodes.length).toBe(0);
  expect(b.firstChild!.firstChild).toBe(content);
  setTarget(undefined);
  expect(content.parentNode!.parentNode).toBe(document.body);
  expect(portals().length).toBe(1);
});

test('a mount that is read again but has not changed does not move the content', () => {
  const target = document.body.appendChild(document.createElement('div'));
  const [version, setVersion] = signal(0);
  mount(() =>
    createComponent(Portal, {
      get mount() {
        version();
        return target;
      },
      children: 'x',
    }),
  );
  const after = target.appendChild(document.createElement('i'));
  setVersion(1);
  expect(target.lastChild).toBe(after);
});

test('delegated events bubble to where the Portal was placed, not to its DOM ancestors', () => {
  delegateEvents(['click']);
  const target = document.body.appendChild(document.createElement('section'));
  const seen: unknown[] = [];
  const button = el('button', 'go');
  const parent = el('div');
  const listen = (node: Element) =>
    addEventListener(node, 'click', (e) => seen.push([e.currentTarget, e.target]), true);
  const box = mount(() => {
    parent.append(createComponent(Portal, { mount: target, children: button }) as Node);
    return parent;
  });
  for (const node of [button, parent, box, target]) listen(node);
  fire(button);
  expect(seen).toEqual([
    [button, button],
    [parent, button],
    [box, button],
  ]);
});

test('stopPropagation inside the portal stops the event; native listeners follow the DOM', () => {
  delegateEvents(['click']);
  const target = document.body.appendChild(document.createElement('section'));
  const calls: string[] = [];
  const button = el('button', 'go');
  const parent = el('div');
  mount(() => {
    parent.append(createComponent(Portal, { mount: target, children: button }) as Node);
    return parent;
  });
  addEventListener(button, 'click', (e) => e.stopPropagation(), true);
  addEventListener(parent, 'click', () => calls.push('delegated parent'), true);
  parent.addEventListener('click', () => calls.push('native parent'));
  target.addEventListener('click', () => calls.push('native mount'));
  fire(button);
  expect(calls).toEqual(['native mount']);
});

test('nested portals bubble through each placement', () => {
  delegateEvents(['click']);
  const first = document.body.appendChild(document.createElement('section'));
  const second = document.body.appendChild(document.createElement('section'));
  const calls: string[] = [];
  const button = el('button', 'go');
  const outer = el('div');
  const inner = el('article');
  mount(() => {
    outer.append(
      createComponent(Portal, {
        mount: first,
        get children() {
          inner.append(createComponent(Portal, { mount: second, children: button }) as Node);
          return inner;
        },
      }) as Node,
    );
    return outer;
  });
  addEventListener(inner, 'click', () => calls.push('inner'), true);
  addEventListener(outer, 'click', () => calls.push('outer'), true);
  addEventListener(first, 'click', () => calls.push('first'), true);
  fire(button);
  expect(second.textContent).toBe('go');
  expect(calls).toEqual(['inner', 'outer']);
  dispose!();
  dispose = undefined;
  expect(portals()).toEqual([]);
});

test('markup named like a host link does not reroute or loop the walk', () => {
  delegateEvents(['click']);
  const outer = document.body.appendChild(document.createElement('div'));
  outer.innerHTML = '<form><input name="_$host"><button type="button">go</button></form><i id="_$host"></i>';
  const form = outer.firstChild as HTMLElement;
  const button = form.lastChild as HTMLElement;
  const calls: string[] = [];
  addEventListener(button, 'click', () => calls.push('button'), true);
  addEventListener(form, 'click', () => calls.push('form'), true);
  addEventListener(outer, 'click', () => calls.push('outer'), true);
  addEventListener(document.body, 'click', () => calls.push('body'), true);
  fire(button);
  addEventListener(document.body, 'click', null as unknown as () => void, true);
  expect(calls).toEqual(['button', 'form', 'outer', 'body']);
});

test('portal content that holds its own marker does not loop', () => {
  delegateEvents(['click']);
  const content = el('div');
  const button = content.appendChild(el('button', 'go'));
  const calls: string[] = [];
  mount(() => {
    content.append(createComponent(Portal, { children: content }) as Node);
    return null;
  });
  addEventListener(button, 'click', () => calls.push('button'), true);
  addEventListener(content, 'click', () => calls.push('content'), true);
  fire(button);
  expect(calls).toEqual(['button', 'content']);
});

test('what runs while the content moves does not subscribe the move', () => {
  const a = document.body.appendChild(document.createElement('div'));
  const b = document.body.appendChild(document.createElement('div'));
  const [target, setTarget] = signal<Node>(a);
  const [other, setOther] = signal(0);
  let reads = 0;
  if (!customElements.get('x-reader')) {
    customElements.define(
      'x-reader',
      class extends HTMLElement {
        read?: () => void;
        connectedCallback() {
          this.read?.();
        }
      },
    );
  }
  const reader = document.createElement('x-reader') as HTMLElement & { read?: () => void };
  reader.read = () => other();
  mount(() =>
    createComponent(Portal, {
      get mount() {
        reads++;
        return target();
      },
      children: reader,
    }),
  );
  setTarget(b);
  const before = reads;
  setOther(1);
  expect(reads).toBe(before);
});

test('a Portal without a mount says so when there is no document.body', () => {
  Object.defineProperty(document, 'body', { configurable: true, value: null });
  try {
    expect(() => createRoot(() => Portal({ children: 'x' }))).toThrow(/<Portal> needs document\.body/);
  } finally {
    delete (document as { body?: unknown }).body;
  }
});
