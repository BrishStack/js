// biome-ignore-all lint/complexity/noUselessFragments: the compiler is tested with them.
// biome-ignore-all lint/correctness/noUnusedVariables: `use:` directives are used in the markup.
// biome-ignore-all lint/a11y: elements to compile, not to be used.
// Real JSX, compiled by this package's Vite plugin (see vitest.config.ts), run against the DOM.
import { createContext, For, Show, signal, useContext } from '@brishstack/js';
import { store } from '@brishstack/store';
import { Portal, render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';

declare module '@brishstack/js/jsx-runtime' {
  namespace JSX {
    interface IntrinsicElements {
      'my-thing': { 'data-a'?: string };
    }
  }
}

let dispose: (() => void) | undefined;
const host = document.body.appendChild(document.createElement('div'));
afterEach(() => {
  dispose?.();
  dispose = undefined;
  host.textContent = '';
});
const show = (view: () => unknown) => {
  dispose = render(view as never, host);
  return host;
};
/** The markup without the comment markers that hold insert positions. */
const html = () => host.innerHTML.replace(/<!---->/g, '');

test('static markup, entities and whitespace', () => {
  show(() => (
    <div class="a" id="x" data-n={1} hidden={false}>
      <p title={'q"uote'}>Tom &amp; Jerry &lt;3</p>
      {'<b>text</b>'} {2}
      <br />
    </div>
  ));
  expect(host.querySelector('p')!.textContent).toBe('Tom & Jerry <3');
  expect(host.querySelector('p')!.title).toBe('q"uote');
  expect(host.querySelector('b')).toBeNull();
  expect(host.querySelector('div')!.getAttribute('data-n')).toBe('1');
  expect(host.querySelector('div')!.hasAttribute('hidden')).toBe(false);
  expect(host.textContent).toBe('Tom & Jerry <3<b>text</b> 2');
});

test('a called signal stays live in text and attributes, without rebuilding the element', () => {
  const [name, setName] = signal('Ada');
  const [count, setCount] = signal(1);
  show(() => (
    <p title={name()} class={count() > 1 ? 'many' : 'one'}>
      {name()} has {count() * 2}!
    </p>
  ));
  const p = host.querySelector('p')!;
  expect(p.textContent).toBe('Ada has 2!');
  setName('Bo');
  setCount(3);
  expect(p.textContent).toBe('Bo has 6!');
  expect([p.title, p.className]).toEqual(['Bo', 'many']);
  expect(host.querySelector('p')).toBe(p);
});

test('a signal passed without calling it is live as a child', () => {
  const [n, setN] = signal(1);
  show(() => <p>{n}</p>);
  setN(2);
  expect(host.textContent).toBe('2');
});

test('siblings around dynamic children keep their places', () => {
  const [a, setA] = signal('a');
  const [b, setB] = signal('b');
  show(() => (
    <div>
      <i>1</i>
      {a()}
      {b()}
      <i>2</i>
      <span>
        {a()}
        <em>{b()}</em>
      </span>
    </div>
  ));
  setA('A');
  setB('B');
  expect(html()).toBe('<div><i>1</i>AB<i>2</i><span>A<em>B</em></span></div>');
});

test('delegated and native events, ref and use:', () => {
  const log: string[] = [];
  let button!: HTMLButtonElement;
  const mounted = (el: Element, arg: () => unknown) => log.push(`use ${el.tagName} ${String(arg())}`);
  show(() => (
    <div onClick={() => log.push('outer')}>
      <button
        ref={button}
        use:mounted={'yes'}
        onClick={(e) => log.push(`click ${e.currentTarget.tagName}`)}
        on:custom={() => log.push('custom')}
      />
    </div>
  ));
  button.click();
  button.dispatchEvent(new Event('custom'));
  expect(log).toEqual(['use BUTTON yes', 'click BUTTON', 'outer', 'custom']);
});

test('ref as an object with `current`, also in a variable that can be assigned', () => {
  const fixed: { current?: HTMLParagraphElement } = {};
  // biome-ignore lint/style/useConst: a `let` is what this test is about.
  let loose: { current?: HTMLParagraphElement } = {};
  const holder = { element: undefined as HTMLParagraphElement | undefined };
  show(() => (
    <div>
      <p ref={fixed} />
      <p ref={loose} />
      <p ref={holder.element} />
    </div>
  ));
  const [a, b, c] = host.querySelectorAll('p');
  expect([fixed.current, loose.current, holder.element]).toEqual([a, b, c]);
  expect(loose).toHaveProperty('current');
});

test('ref as a callback', () => {
  let seen: Element | undefined;
  show(() => <p ref={(el: Element) => (seen = el)} />);
  expect(seen?.tagName).toBe('P');
});

test('classList, style, value, checked and prop:', () => {
  const [on, setOn] = signal(false);
  const [state, setState] = store({ css: { color: 'red' } as Record<string, string> });
  show(() => (
    <form>
      <p classList={{ on: on() }} style={state.css} />
      <input value={on() ? 'yes' : 'no'} />
      <input type="checkbox" checked={on()} />
      <b prop:title={on() ? 't' : 'f'} />
    </form>
  ));
  const [text, box] = host.querySelectorAll('input');
  const p = host.querySelector('p')!;
  expect([p.style.color, text!.value, box!.checked]).toEqual(['red', 'no', false]);
  setOn(true);
  setState('css', 'color', 'blue');
  expect([p.className, p.style.color, text!.value, box!.checked]).toEqual(['on', 'blue', 'yes', true]);
  expect(host.querySelector('b')!.title).toBe('t');
});

test('a select keeps its value over the options it renders', () => {
  show(() => (
    <select value="b">
      <For each={['a', 'b', 'c']}>{(v) => <option value={v}>{v}</option>}</For>
    </select>
  ));
  expect(host.querySelector('select')!.value).toBe('b');
});

test('spread stays live and keeps explicit props and children', () => {
  const [title, setTitle] = signal('one');
  const rest = {
    get title() {
      return title();
    },
  };
  let clicks = 0;
  show(() => (
    <p {...rest} id="x" onClick={() => clicks++}>
      {title()}
    </p>
  ));
  const p = host.querySelector('p')!;
  p.click();
  setTitle('two');
  expect([p.title, p.id, p.textContent, clicks]).toEqual(['two', 'x', 'two', 1]);
});

test('javascript: URLs from data are neutralised', () => {
  const url = () => 'javascript:alert(1)';
  show(() => <a href={url()}>x</a>);
  expect(host.querySelector('a')!.getAttribute('href')).toBe('#');
});

test('components get live props and lazy children', () => {
  const [n, setN] = signal(1);
  let made = 0;
  function Box(props: { n: number; label: string; children?: unknown }) {
    made++;
    return (
      <section title={props.label}>
        {props.n}
        {props.children as never}
      </section>
    );
  }
  show(() => (
    <Box n={n()} label="box">
      <i>{n()}</i> tail
    </Box>
  ));
  setN(2);
  expect(html()).toBe('<section title="box">2<i>2</i> tail</section>');
  expect(made).toBe(1);
});

test('Show rebuilds only when truthiness changes, For keeps rows', () => {
  const [items, setItems] = signal([1, 2]);
  let built = 0;
  const row = (n: number) => {
    built++;
    return <li>{n}</li>;
  };
  show(() => (
    <>
      <ul>
        <For each={items()}>{row}</For>
      </ul>
      <Show when={items().length > 2} fallback={<p>few</p>}>
        <p>many</p>
      </Show>
    </>
  ));
  const fallback = host.querySelector('p');
  setItems([2, 1]);
  expect(built).toBe(2);
  expect(host.querySelector('p')).toBe(fallback);
  setItems([1, 2, 3]);
  expect(host.textContent).toBe('123many');
});

test('a condition with JSX branches is rebuilt only when it flips', () => {
  const [n, setN] = signal(1);
  let built = 0;
  const Big = () => {
    built++;
    return <b>big</b>;
  };
  show(() => (
    <div>
      {n() > 0 && <Big />}
      {n() > 5 ? <i>high</i> : <u>low</u>}
    </div>
  ));
  const u = host.querySelector('u');
  setN(2);
  expect(built).toBe(1);
  expect(host.querySelector('u')).toBe(u);
  setN(9);
  expect(html()).toBe('<div><b>big</b><i>high</i></div>');
  setN(0);
  expect(html()).toBe('<div><u>low</u></div>');
});

test('fragments, nested and as a component result', () => {
  const [n, setN] = signal(1);
  const Pair = () => (
    <>
      a{n()}
      <i>b</i>
    </>
  );
  show(() => (
    <div>
      <Pair />
      <>
        <u />
      </>
    </div>
  ));
  setN(2);
  expect(html()).toBe('<div>a2<i>b</i><u></u></div>');
});

test('svg, mathml and custom elements', () => {
  const [r, setR] = signal(1);
  show(() => (
    <div>
      <svg>
        <circle r={r()} />
      </svg>
      <math>
        <mi>x</mi>
      </math>
      <my-thing data-a="1" />
    </div>
  ));
  setR(4);
  const circle = host.querySelector('circle')!;
  expect(circle.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(circle.getAttribute('r')).toBe('4');
  // happy-dom does not know the MathML namespace; the browsers check it.
  if (!navigator.userAgent.includes('HappyDOM')) {
    expect(host.querySelector('mi')!.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  }
});

test('a list of SVG elements is created in the SVG namespace', () => {
  show(() => (
    <svg>
      <For each={[1, 2]}>{(n) => <circle r={n} />}</For>
    </svg>
  ));
  expect([...host.querySelectorAll('circle')].every((c) => c.namespaceURI === 'http://www.w3.org/2000/svg')).toBe(true);
});

test('table rows', () => {
  show(() => (
    <table>
      <tbody>
        <For each={['a']}>
          {(name) => (
            <tr>
              <td>{name}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  ));
  expect(host.querySelector('tbody > tr > td')!.textContent).toBe('a');
});

test('context providers and portals', () => {
  const Theme = createContext('light');
  const Read = () => <i>{useContext(Theme)}</i>;
  const elsewhere = document.createElement('div');
  show(() => (
    <Theme.Provider value="dark">
      <Read />
      <Portal mount={elsewhere}>
        <Read />
      </Portal>
    </Theme.Provider>
  ));
  expect(host.textContent).toBe('dark');
  expect(elsewhere.textContent).toBe('dark');
});

test('member expression components and namespaced attributes', () => {
  const ui = { Tag: (props: { text: string }) => <b>{props.text}</b> };
  show(() => (
    <div attr:data-x="1">
      <ui.Tag text="hi" />
    </div>
  ));
  expect(html()).toBe('<div data-x="1"><b>hi</b></div>');
});

const banner = <header data-a="1">{'made when the module loads'}</header>;

test('JSX at module level, in loops, and as an attribute value', () => {
  const [items, setItems] = signal(['a']);
  show(() => (
    <div>
      {banner}
      <ul>
        {items().map((item) => (
          <li>{item}</li>
        ))}
      </ul>
      <Show when={items().length > 1} fallback={<i>one</i>}>
        <b>more</b>
      </Show>
    </div>
  ));
  expect(host.textContent).toBe('made when the module loadsaone');
  setItems(['a', 'b']);
  expect(host.textContent).toBe('made when the module loadsabmore');
});

test('deep elements are reached past text, comments and earlier inserts', () => {
  const [n, setN] = signal(1);
  show(() => (
    <div>
      one {n()} two
      <section>
        {n()}
        <p>
          three <b title={String(n())}>{n()}</b>
          <u class={`u${n()}`} />
        </p>
      </section>
    </div>
  ));
  setN(7);
  expect(host.querySelector('b')!.title).toBe('7');
  expect(host.querySelector('b')!.textContent).toBe('7');
  expect(host.querySelector('u')!.className).toBe('u7');
  expect(host.querySelector('section')!.textContent).toBe('7three 7');
});

// happy-dom's parser does not treat these elements' text as browsers do; the browsers check it.
test.skipIf(navigator.userAgent.includes('HappyDOM'))('text keeps its characters in pre, textarea and style', () => {
  show(() => (
    <div>
      <pre>{'\nsecond line'}</pre>
      <textarea>{'\nfoo'}</textarea>
      <style>{'a::before { content: "<&>" }'}</style>
    </div>
  ));
  expect(host.querySelector('pre')!.textContent).toBe('\nsecond line');
  expect(host.querySelector('textarea')!.value).toBe('\nfoo');
  expect(host.querySelector('style')!.textContent).toBe('a::before { content: "<&>" }');
});

test('a spread gives its children to an element that has none of its own', () => {
  const rest = { children: 'from the spread' };
  show(() => (
    <div>
      <p {...rest} />
      <p {...rest}>own</p>
    </div>
  ));
  expect([...host.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['from the spread', 'own']);
});

test('a condition given to a component as its child is rebuilt only when it flips', () => {
  const [n, setN] = signal(1);
  let built = 0;
  const Big = () => {
    built++;
    return <b>big</b>;
  };
  const Box = (props: { children?: unknown }) => <div>{props.children as never}</div>;
  show(() => <Box>{n() > 0 && <Big />}</Box>);
  setN(2);
  setN(3);
  expect([built, host.textContent]).toEqual([1, 'big']);
  setN(0);
  expect(host.textContent).toBe('');
});
