// biome-ignore-all lint/complexity/noUselessFragments: the compiler is tested with them.
// biome-ignore-all lint/a11y: elements to compile, not to be used.
// biome-ignore-all lint/correctness/noUnusedVariables: `use:` directives are used in the markup.
// Real JSX, compiled by this package's Vite plugin for the server (a Node test is a server build),
// rendered to a string in plain Node.
import { createContext, For, onMount, Show, signal, useContext } from '@brishstack/js';
import { ErrorBoundary, resource, Suspense } from '@brishstack/js/async';
import { Dynamic, Portal, type Renderable } from '@brishstack/web';
import * as server from '@brishstack/web/server';
import { expect, test } from 'vitest';

// The page without what hydration reads (keys, markers): one test below checks those.
const plain = (html: string) => html.replace(/ data-hk="\d+"| data-ht|<!--\[-->|<!---->/g, '');
const renderToString = (fn: () => Renderable) => plain(server.renderToString(fn));
const renderToStringAsync = async (fn: () => Renderable) => plain(await server.renderToStringAsync(fn));

test('there is no DOM here', () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
});

test('marks what hydration needs: template keys, inserted places, elements the browser fills', () => {
  const [n] = signal(1);
  const Item = (props: { label: string }) => <li>{props.label}</li>;
  expect(
    server.renderToString(() => (
      <ul title="t">
        <Item label="a" />
        <li>
          {n()} and {n()}
        </li>
        <li>static</li>
      </ul>
    )),
  ).toBe(
    '<ul data-hk="0" title="t"><!--[--><li data-hk="1" data-ht>a</li><!----><li><!--[-->1<!----> and <!--[-->1<!----></li><li>static</li></ul>',
  );
});

test('static markup, entities, booleans and void elements', () => {
  const out = renderToString(() => (
    <div class="a" id="x" data-n={1} hidden={false} title={'q"uote'}>
      <p>Tom &amp; Jerry &lt;3</p>
      <input disabled />
      <br />
    </div>
  ));
  expect(out).toBe(
    '<div class="a" id="x" data-n="1" title="q&quot;uote"><p>Tom &amp; Jerry &lt;3</p><input disabled><br></div>',
  );
});

test('live text and attributes, escaped', () => {
  const [name] = signal('<Ada & "Bo">');
  const out = renderToString(() => (
    <p title={name()} className={`x ${'y'}`}>
      Hi {name()}, {1 + 1}!
    </p>
  ));
  expect(out).toBe('<p title="&lt;Ada &amp; &quot;Bo&quot;&gt;" class="x y">Hi &lt;Ada &amp; "Bo"&gt;, 2!</p>');
});

test('leaves out handlers, refs and directives, and runs none of them', () => {
  const ran: string[] = [];
  const track = (_: unknown) => {
    ran.push('directive');
  };
  let el: HTMLButtonElement | undefined;
  const out = renderToString(() => (
    <button
      type="button"
      onClick={() => ran.push('click')}
      on:custom={() => ran.push('custom')}
      ref={el}
      use:track
      prop:value="v"
    >
      Go
    </button>
  ));
  expect(out).toBe('<button type="button">Go</button>');
  expect(ran).toEqual([]);
  expect(el).toBeUndefined();
});

test('styles, class lists and urls as the browser writes them', () => {
  const [on] = signal(true);
  const [link] = signal('javascript:alert(1)');
  const out = renderToString(() => (
    <a href={link()} style={{ fontSize: '2px', color: on() ? 'red' : null }} classList={{ a: on(), b: false }}>
      x
    </a>
  ));
  expect(out).toBe('<a href="#" style="font-size:2px;color:red" class="a">x</a>');
});

test('components, children, fragments and control flow', () => {
  const Theme = createContext('light');
  const Item = (props: { label: string; children?: Renderable }) => (
    <li data-theme={useContext(Theme)}>
      {props.label}
      {props.children}
    </li>
  );
  const [items] = signal(['a', '<b>']);
  const [open] = signal(false);
  const out = renderToString(() => (
    <Theme.Provider value="dark">
      <ul>
        <For each={items()}>{(item) => <Item label={item} />}</For>
        <Item label="c">
          <>
            <i>1</i>
            <i>2</i>
          </>
        </Item>
      </ul>
      <Show when={open()} fallback={<p>closed</p>}>
        <p>open</p>
      </Show>
    </Theme.Provider>
  ));
  expect(out).toBe(
    '<ul><li data-theme="dark">a</li><li data-theme="dark">&lt;b&gt;</li><li data-theme="dark">c<i>1</i><i>2</i></li></ul><p>closed</p>',
  );
});

test('a spread writes the attributes and, when the element has none of its own, the children', () => {
  const props = { id: 'i', class: 'c', onClick: () => {}, children: 'given' };
  expect(renderToString(() => <div {...props} title="t" />)).toBe('<div id="i" class="c" title="t">given</div>');
  expect(renderToString(() => <div {...props}>own</div>)).toBe('<div id="i" class="c">own</div>');
  expect(renderToString(() => <br {...{ class: 'x' }} />)).toBe('<br class="x">');
});

test('innerHTML is written as markup, textContent as text', () => {
  expect(renderToString(() => <div innerHTML={'<b>bold</b>'} />)).toBe('<div><b>bold</b></div>');
  expect(renderToString(() => <div prop:textContent={'<b>'} />)).toBe('<div>&lt;b&gt;</div>');
  expect(renderToString(() => <textarea prop:value="a<b" />)).toBe('<textarea>a&lt;b</textarea>');
});

test('a textarea shows its value; style and script text is not escaped', () => {
  const [text] = signal('a < b');
  expect(renderToString(() => <textarea value={text()} />)).toBe('<textarea>a &lt; b</textarea>');
  const css = 'a > b { color: red }';
  expect(renderToString(() => <style>{css}</style>)).toBe('<style>a > b { color: red }</style>');
  const sneaky = '</style><script>x</script>';
  expect(renderToString(() => <style>{sneaky}</style>)).toBe('<style><\\/style><script>x<\\/script></style>');
});

test('svg, Portal and Dynamic', () => {
  expect(
    renderToString(() => (
      <svg viewBox="0 0 8 8">
        <circle r={4} />
      </svg>
    )),
  ).toBe('<svg viewBox="0 0 8 8"><circle r="4"></circle></svg>');
  expect(
    renderToString(() => (
      <div>
        <Portal>
          <p>away</p>
        </Portal>
        <Dynamic component="h2">title</Dynamic>
      </div>
    )),
  ).toBe('<div><h2>title</h2></div>');
});

test('effects and onMount do not run', () => {
  const ran: string[] = [];
  const Thing = () => {
    onMount(() => {
      ran.push('mount');
    });
    return <p>thing</p>;
  };
  expect(renderToString(() => <Thing />)).toBe('<p>thing</p>');
  expect(ran).toEqual([]);
});

test('waits for resources, and catches what they throw', async () => {
  const User = () => {
    const [user] = resource(async () => ({ name: 'Ada' }));
    return <h1>{user()?.name}</h1>;
  };
  const Broken = () => {
    const [data] = resource(async (): Promise<string> => {
      throw new Error('down');
    });
    return <p>{data()}</p>;
  };
  const out = await renderToStringAsync(() => (
    <main>
      <Suspense fallback={<p>loading</p>}>
        <User />
      </Suspense>
      <ErrorBoundary fallback={(error: unknown) => <p>{(error as Error).message}</p>}>
        <Suspense fallback={<p>loading</p>}>
          <Broken />
        </Suspense>
      </ErrorBoundary>
    </main>
  ));
  expect(out).toBe('<main><h1>Ada</h1><p>down</p></main>');
});

test('less common markup: attr:, a select, several spreads and raw text with a spread', () => {
  const [n] = signal(2);
  const a = { id: 'a' };
  const b = { title: 'b' };
  expect(
    renderToString(() => (
      <section attr:data-x="1" className="c">
        <select value="x">
          <option value="x">X</option>
        </select>
        <p {...a} {...b} data-n={n()} onClick={() => {}}>
          {n()} and {'text'}
        </p>
        <style {...a}>{'a > b {}'}</style>
      </section>
    )),
  ).toBe(
    '<section data-x="1" class="c"><select><option value="x">X</option></select><p id="a" title="b" data-n="2">2 and text</p><style id="a">a > b {}</style></section>',
  );
});

test('a ref on a component compiles, and is never called with an element on the server', () => {
  const seen: unknown[] = [];
  const Field = (props: { ref?: (el: HTMLInputElement) => void }) => {
    // A component may call its ref itself; compiled JSX hands it on through `use`, which does nothing here.
    props.ref?.({} as HTMLInputElement);
    return <input ref={props.ref} />;
  };
  expect(renderToString(() => <Field ref={(el) => seen.push(el)} />)).toBe('<input>');
  expect(seen).toEqual([]);
});
