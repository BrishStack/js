// biome-ignore-all lint/a11y: elements to compile, not to be used.
// biome-ignore-all lint/style/useConst: a `let` is what a test is about.
// Cases a review of the compiler found.
import { onMount, Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';

let dispose: (() => void) | undefined;
const host = document.body.appendChild(document.createElement('div'));
afterEach(() => {
  dispose?.();
  dispose = undefined;
  host.textContent = '';
});
const show = (view: () => unknown) => {
  dispose = render(view as never, host);
};

test('setting up an element in a branch does not subscribe the branch', () => {
  const [ref, setRef] = signal<HTMLParagraphElement | undefined>(undefined);
  const [handler, setHandler] = signal<() => void>(() => {});
  const [extra] = signal({ id: 'x' });
  const holder = {
    get el() {
      return ref();
    },
    set el(value: HTMLParagraphElement | undefined) {
      setRef(value);
    },
  };
  const handlers = {
    get click() {
      return handler();
    },
  };
  show(() => (
    <Show when={true}>
      <p ref={holder.el} />
      <button type="button" onClick={handlers.click} />
      <i {...extra()} />
    </Show>
  ));
  const [p, button, i] = ['p', 'button', 'i'].map((tag) => host.querySelector(tag));
  setHandler(() => () => {});
  setRef(undefined);
  expect(['p', 'button', 'i'].map((tag) => host.querySelector(tag))).toEqual([p, button, i]);
});

test('a nested ternary rebuilds a branch only when its condition flips', () => {
  const [a] = signal(false);
  const [b, setB] = signal(1);
  show(() => <div>{a() ? <i /> : b() ? <b>b</b> : <u />}</div>);
  const first = host.querySelector('b');
  setB(2);
  expect(host.querySelector('b')).toBe(first);
  setB(0);
  expect(host.querySelector('u')).not.toBeNull();
});

test('a condition is read once for each change, also when it is falsy', () => {
  let reads = 0;
  const [n, setN] = signal(0);
  const count = () => {
    reads++;
    return n();
  };
  show(() => <p>{count() && <b />}</p>);
  expect([reads, host.textContent]).toEqual([1, '0']);
  setN(1);
  expect(reads).toBe(2);
});

test('setup runs in the order of the markup', () => {
  const log: string[] = [];
  const at = (name: string) => {
    log.push(name);
    return name;
  };
  const Child = () => {
    at('component');
    return null;
  };
  let outer: HTMLDivElement | undefined;
  const Seen = (props: { parent: unknown }) => {
    log.push(props.parent ? 'has parent' : 'no parent');
    onMount(() => {});
    return null;
  };
  show(() => (
    <div id={at('div')} ref={outer}>
      <Child />
      <span id={at('span')}>
        <Seen parent={outer} />
      </span>
    </div>
  ));
  expect(log).toEqual(['div', 'component', 'span', 'has parent']);
});

test('a string in braces is kept as it is', () => {
  const Echo = (props: { text: string }) => <b>{props.text}</b>;
  show(() => (
    <div>
      <i title={'x\n  y'} />
      <Echo text={'x\n  y'} />
    </div>
  ));
  expect(host.querySelector('i')!.title).toBe('x\n  y');
  expect(host.querySelector('b')!.textContent).toBe('x\n  y');
});

test('a `children` attribute on an element gives it children', () => {
  show(() => <div children={<span>s</span>} />);
  expect(host.querySelector('div > span')!.textContent).toBe('s');
});

test('dynamic and fixed text mix in title, textarea and style', () => {
  const [name, setName] = signal('Ada');
  show(() => (
    <div>
      <textarea>Hello {name()}</textarea>
      <style>
        a::before {'{'} content: "{name()}" {'}'}
      </style>
    </div>
  ));
  expect(host.querySelector('textarea')!.textContent).toBe('Hello Ada');
  setName('Bo');
  expect(host.querySelector('style')!.textContent).toBe('a::before { content: "Bo" }');
});

test('a ref in a member is read once', () => {
  let reads = 0;
  const holder: { el?: HTMLParagraphElement } = {};
  const get = () => {
    reads++;
    return holder;
  };
  show(() => <p ref={get().el} />);
  expect([reads, holder.el?.tagName]).toEqual([1, 'P']);
});

test('MathML elements keep their namespace when they are a root', () => {
  const Space = () => <mspace />;
  show(() => (
    <math>
      <Space />
    </math>
  ));
  if (!navigator.userAgent.includes('HappyDOM')) {
    expect(host.querySelector('mspace')!.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  }
});
