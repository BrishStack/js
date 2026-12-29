import { afterEach, expect, test, vi } from 'vitest';
import { html, live, mathml, svg } from '../src/html/index.js';
import { createRoot, signal } from '@brishstack/signals';
import { For, type Renderable, Show } from '@brishstack/js';
import { render } from '../src/index.js';
import { insert } from '../src/index.js';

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

// The markup a box shows, without the empty comments that mark live slots.
const shown = (node: Element) => node.innerHTML.replaceAll('<!---->', '');

test('a literal is parsed once however often it is rendered', () => {
  // Each parse creates one <template> element.
  const create = document.createElement.bind(document);
  let writes = 0;
  const spy = vi
    .spyOn(document, 'createElement')
    .mockImplementation((name: string, options?: ElementCreationOptions) => {
      if (name === 'template') writes++;
      return create(name, options);
    });
  try {
    const row = (text: string) => html`<li class="row">${text}</li>`;
    const box = mount(() => html`<ul>${['a', 'b', 'c'].map(row)}</ul>`);
    // The outer literal and the row literal, each once.
    expect(writes).toBe(2);
    expect(shown(box)).toBe('<ul><li class="row">a</li><li class="row">b</li><li class="row">c</li></ul>');
    row('d');
    expect(writes).toBe(2);
    // The same text in another literal is another template.
    const other = (text: string) => html`<li class="row">${text}</li>`;
    other('e');
    expect(writes).toBe(3);
  } finally {
    spy.mockRestore();
  }
});

test('text, node, array, accessor slots', () => {
  const [count, setCount] = signal(1);
  const node = document.createElement('em');
  node.textContent = 'node';
  const box = mount(
    () =>
      html`<p>${'text'} ${42} ${node} ${['x', html`<b>y</b>`, null, false]} ${() => count() * 2} ${count}${null}${undefined}</p>`,
  );
  expect(shown(box)).toBe('<p>text 42 <em>node</em> x<b>y</b> 2 1</p>');
  setCount(5);
  expect(shown(box)).toBe('<p>text 42 <em>node</em> x<b>y</b> 10 5</p>');
});

test('one root comes back as the element; several roots as an array; outer whitespace is dropped', () => {
  const one = html`
    <div class="one"></div>
  `;
  expect(one).toBeInstanceOf(HTMLDivElement);
  const many = html`<i>a</i> <i>b</i>` as Node[];
  expect(Array.isArray(many)).toBe(true);
  expect(many.map((n) => n.textContent)).toEqual(['a', ' ', 'b']);
  // A template that is only a slot is the value.
  const fn = () => 'x';
  expect(html`${fn}`).toBe(fn);
  expect(html``).toEqual([]);
});

test('a top-level accessor slot of a multi-root template stays live wherever it is inserted', () => {
  const [n, setN] = signal(1);
  const nodes = html`<i>a</i>${() => `n${n()}`}<i>b</i>`;
  const first = document.body.appendChild(document.createElement('div'));
  const second = document.body.appendChild(document.createElement('div'));
  const [where, setWhere] = signal<HTMLElement | null>(first);
  dispose = createRoot((d) => {
    insert(first, () => (where() === first ? nodes : null));
    insert(second, () => (where() === second ? nodes : null));
    return d;
  });
  expect(first.innerHTML).toBe('<i>a</i>n1<i>b</i>');
  setN(2);
  expect(first.innerHTML).toBe('<i>a</i>n2<i>b</i>');
  // Removed, then inserted somewhere else, then back.
  setWhere(null);
  expect(first.innerHTML).toBe('');
  setWhere(second);
  expect(second.innerHTML).toBe('<i>a</i>n2<i>b</i>');
  setN(3);
  expect(second.innerHTML).toBe('<i>a</i>n3<i>b</i>');
  setWhere(first);
  expect(second.innerHTML).toBe('');
  setN(4);
  expect(first.innerHTML).toBe('<i>a</i>n4<i>b</i>');
});

test('a slot that is the only child of its element needs no marker, live or not', () => {
  const [label, setLabel] = signal<Renderable>('a');
  const node = document.createElement('em');
  const box = mount(() => html`<p><a>${label}</a><b>${'x'}</b><i>${() => [node, 'y']}</i><u>${label} </u></p>`);
  // Only the slot that shares its element with static text keeps a marker.
  expect(box.innerHTML).toBe('<p><a>a</a><b>x</b><i><em></em>y</i><u>a<!----> </u></p>');
  setLabel(null);
  expect(box.innerHTML).toBe('<p><a></a><b>x</b><i><em></em>y</i><u><!----> </u></p>');
  setLabel(['c', 'd']);
  expect(box.innerHTML).toBe('<p><a>cd</a><b>x</b><i><em></em>y</i><u>cd<!----> </u></p>');
  setLabel('e');
  expect(box.innerHTML).toBe('<p><a>e</a><b>x</b><i><em></em>y</i><u>e<!----> </u></p>');
  // The only child of the root element, too.
  const [n, setN] = signal(1);
  const root = html`<span>${n}</span>` as HTMLElement;
  expect(root.outerHTML).toBe('<span>1</span>');
  setN(2);
  expect(root.outerHTML).toBe('<span>2</span>');
});

test('multi-root html rows in For keep their nodes through reorder, removal and re-insert', () => {
  const [list, setList] = signal(['a', 'b', 'c']);
  const [suffix, setSuffix] = signal('!');
  let created = 0;
  const box = mount(
    () =>
      html`<div>${For({
        get each() {
          return list();
        },
        children: (x: string) => {
          created++;
          return html`<b>${x}</b>${() => x + suffix()}<i></i>`;
        },
      })}</div>`,
  );
  const div = box.firstChild as HTMLElement;
  const text = () => shown(div);
  expect(text()).toBe('<b>a</b>a!<i></i><b>b</b>b!<i></i><b>c</b>c!<i></i>');
  const bOfA = div.querySelector('b')!;
  setList(['c', 'a', 'b']);
  expect(text()).toBe('<b>c</b>c!<i></i><b>a</b>a!<i></i><b>b</b>b!<i></i>');
  expect(div.querySelectorAll('b')[1]).toBe(bOfA);
  setSuffix('?');
  expect(text()).toBe('<b>c</b>c?<i></i><b>a</b>a?<i></i><b>b</b>b?<i></i>');
  setList(['a']);
  expect(text()).toBe('<b>a</b>a?<i></i>');
  setList(['b', 'a', 'd']);
  expect(text()).toBe('<b>b</b>b?<i></i><b>a</b>a?<i></i><b>d</b>d?<i></i>');
  expect(div.querySelectorAll('b')[1]).toBe(bOfA);
  expect(created).toBe(5);
  setSuffix('.');
  expect(text()).toBe('<b>b</b>b.<i></i><b>a</b>a.<i></i><b>d</b>d.<i></i>');
});

test('attribute slots, whole and mixed with static text, live when any part is a function', () => {
  const [color, setColor] = signal('red');
  const [size, setSize] = signal(1);
  const box = mount(
    () =>
      html`<p title=${'whole'} class="a ${color} b-${() => size() + 1}" data-x='q&amp;${'s'}' data-y=k${'v'}z data-n=${null} hidden=${false}></p>`,
  );
  const p = box.firstChild as HTMLElement;
  expect(p.getAttribute('title')).toBe('whole');
  expect(p.getAttribute('class')).toBe('a red b-2');
  expect(p.getAttribute('data-x')).toBe('q&s');
  expect(p.getAttribute('data-y')).toBe('kvz');
  expect(p.hasAttribute('data-n')).toBe(false);
  expect(p.hasAttribute('hidden')).toBe(false);
  setColor('blue');
  setSize(4);
  expect(p.getAttribute('class')).toBe('a blue b-5');
  // No placeholder or renamed attribute is left behind.
  expect(Array.from(p.attributes, (a) => a.name).sort()).toEqual(['class', 'data-x', 'data-y', 'title']);
});

test('onClick and onclick delegate; on:x is native; no on… attribute remains', () => {
  const calls: string[] = [];
  const box = mount(
    () =>
      html`<div onClick=${() => calls.push('outer')}><button onclick=${() => calls.push('lower')} on:my-Event=${(e: Event) => calls.push(e.type)} onfocus=${() => calls.push('focus')} onmouseenter="alert(1)" on:x=${'not a function'}>go</button></div>`,
  );
  const button = box.querySelector('button')!;
  button.click();
  expect(calls).toEqual(['lower', 'outer']);
  button.dispatchEvent(new Event('my-Event'));
  expect(calls).toEqual(['lower', 'outer', 'my-Event']);
  button.dispatchEvent(new Event('my-event'));
  expect(calls).toHaveLength(3);
  // `focus` does not bubble: a native listener.
  button.dispatchEvent(new FocusEvent('focus'));
  expect(calls).toEqual(['lower', 'outer', 'my-Event', 'focus']);
  for (const node of box.querySelectorAll('*')) {
    expect(Array.from(node.attributes, (a) => a.name).filter((n) => n.startsWith('on'))).toEqual([]);
  }
  // The native listener goes with the owner.
  dispose!();
  dispose = undefined;
  button.dispatchEvent(new Event('my-Event'));
  expect(calls).toHaveLength(4);
});

test(`ref, use:, prop:, attr:, classList, style, spread via ...=\${object}`, () => {
  const [on, setOn] = signal(true);
  const [width, setWidth] = signal(10);
  const [label, setLabel] = signal('one');
  const refs: Element[] = [];
  const object: { current?: Element } = {};
  const seen: unknown[] = [];
  let cleaned = 0;
  const directive = (el: Element, arg: () => unknown) => {
    seen.push([el.tagName, el.getAttribute('title'), arg?.()]);
    return () => cleaned++;
  };
  const box = mount(
    () =>
      html`<section
        ref=${(el: Element) => refs.push(el)}
        title="t"
        use:tip=${[directive, () => label()]}
        use:bare=${directive}
        prop:innerHTML=${'<b>markup by request</b>'}
        attr:aria-label=${() => label()}
        classList=${() => ({ on: on(), off: !on() })}
        style=${() => ({ width: `${width()}px`, 'padding-top': '1px' })}
        ...=${{ id: 'spread', 'data-k': 'v', onClick: () => seen.push('click') }}
      ></section><p ref=${object} style="color: red" prop:customValue=${{ a: 1 }}></p>`,
  );
  const section = box.querySelector('section')!;
  const p = box.querySelector('p')!;
  expect(refs).toEqual([section]);
  expect(object.current).toBe(p);
  // Directives run after the attributes are set.
  expect(seen).toEqual([
    ['SECTION', 't', 'one'],
    ['SECTION', 't', undefined],
  ]);
  expect(section.innerHTML).toBe('<b>markup by request</b>');
  expect(section.getAttribute('aria-label')).toBe('one');
  expect(section.className).toBe('on');
  expect(section.style.width).toBe('10px');
  expect(section.style.paddingTop).toBe('1px');
  expect(section.id).toBe('spread');
  expect(section.getAttribute('data-k')).toBe('v');
  expect((p as unknown as { customValue: unknown }).customValue).toEqual({ a: 1 });
  expect(p.style.color).toBe('red');
  setOn(false);
  setWidth(20);
  setLabel('two');
  expect(section.className).toBe('off');
  expect(section.style.width).toBe('20px');
  expect(section.getAttribute('aria-label')).toBe('two');
  section.click();
  expect(seen.at(-1)).toBe('click');
  for (const name of ['ref', 'use:tip', 'use:bare', 'prop:innerhtml', 'attr:aria-label', 'classlist', '...']) {
    expect(section.hasAttribute(name)).toBe(false);
  }
  dispose!();
  dispose = undefined;
  expect(cleaned).toBe(2);
});

test('mixed-case names keep their case: SVG viewBox beside slots', () => {
  const [w, setW] = signal(10);
  const box = mount(() => html`<svg viewBox="0 0 ${w} 5" preserveAspectRatio=${'none'}><rect width=${w}></rect></svg>`);
  const el = box.firstChild as SVGSVGElement;
  expect(el.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(el.getAttribute('viewBox')).toBe('0 0 10 5');
  expect(el.getAttribute('preserveAspectRatio')).toBe('none');
  setW(30);
  expect(el.getAttribute('viewBox')).toBe('0 0 30 5');
  expect(el.firstElementChild!.getAttribute('width')).toBe('30');
});

test('textarea, title, select value', () => {
  const [text, setText] = signal('hello');
  const [pick, setPick] = signal('b');
  const options = ['a', 'b', 'c'];
  const box = mount(
    () =>
      html`<textarea>${text}</textarea><textarea>Dear ${'you'},</textarea><title>Page ${text}</title><select value=${pick}>${options.map((o) => html`<option value=${o}>${o}</option>`)}</select><select value=${'z'}><option value=${'y'}>y</option><option value=${'z'}>z</option></select>`,
  );
  const [area, letter] = box.querySelectorAll('textarea');
  const title = box.querySelector('title')!;
  const [select, other] = box.querySelectorAll('select');
  expect(area!.value).toBe('hello');
  expect(letter!.value).toBe('Dear you,');
  expect(title.textContent).toBe('Page hello');
  expect(select!.value).toBe('b');
  // The options are in the same template as the select, after it.
  expect(other!.value).toBe('z');
  setText('bye');
  setPick('c');
  expect(area!.value).toBe('bye');
  expect(title.textContent).toBe('Page bye');
  expect(select!.value).toBe('c');
});

test('interpolated markup and javascript: URLs are inert', () => {
  const evil = '<img src=x onerror="globalThis.pwned=1"><script>globalThis.pwned=1</script>';
  const box = mount(
    () =>
      html`<p>${evil}</p><a href=${'javascript:alert(1)'} title=${'"><img src=x onerror=alert(1)>'}>a</a><a href="java${'script'}:alert(1)">b</a><textarea>${'</textarea><img src=x onerror=alert(1)>'}</textarea><title>${'</title><img src=x>'}</title><iframe srcdoc=${'<script>alert(1)</script>'}></iframe>`,
  );
  expect(box.querySelector('p')!.textContent).toBe(evil);
  expect(box.querySelectorAll('img, script')).toHaveLength(0);
  const [a, b] = box.querySelectorAll('a');
  expect(a!.getAttribute('href')).toBe('#');
  expect(a!.getAttribute('title')).toBe('"><img src=x onerror=alert(1)>');
  expect(b!.getAttribute('href')).toBe('#');
  expect(box.querySelector('textarea')!.value).toBe('</textarea><img src=x onerror=alert(1)>');
  expect(box.querySelector('title')!.textContent).toBe('</title><img src=x>');
  expect(box.querySelector('iframe')!.hasAttribute('srcdoc')).toBe(false);
  expect((globalThis as { pwned?: unknown }).pwned).toBeUndefined();
});

test('a slot in a tag name, attribute name or comment throws a clear error', () => {
  const x = 'x';
  expect(() => html`<${x}></${x}>`).toThrow(/tag name/);
  expect(() => html`<div${x}></div>`).toThrow(/tag name/);
  expect(() => html`<p></${x}>`).toThrow(/tag name/);
  expect(() => html`<div ${x}></div>`).toThrow(/attribute name/);
  expect(() => html`<div data-${x}="1"></div>`).toThrow(/attribute name/);
  expect(() => html`<div a ${x}></div>`).toThrow(/attribute name/);
  expect(() => html`<!-- ${x} -->`).toThrow(/comment/);
  expect(() => html`<!doctype ${x}>`).toThrow(/comment/);
  expect(() => html`<style>${x}</style>`).toThrow(/<style>/);
  expect(() => html`<script>${x}</script>`).toThrow(/<script>/);
  // Where the parser drops it or reads it as text.
  expect(() => html`<xmp>${x}</xmp>`).toThrow(/xmp/);
  // A `<` that is text is fine, and so is a slot after a raw-text element ends.
  const box = mount(() => html`<p>1 < ${'2'}</p><style>p{}</style>${'after'}`);
  expect(box.textContent).toBe('1 < 2p{}after');
});

test('a slot that ends an unquoted value before /> is the whole value; a spread of nothing is nothing', () => {
  const box = mount(() => html`<input value=${'v'}/><input data-a=x${'y'}/><p ...=${null} ...></p>`);
  const [a, b] = box.querySelectorAll('input');
  expect(a!.value).toBe('v');
  expect(b!.getAttribute('data-a')).toBe('xy');
  expect(box.querySelector('p')!.attributes).toHaveLength(0);
});

test('valueless and static special attributes, comments and empty parts', () => {
  const seen: string[] = [];
  const box = mount(
    () =>
      html`<!-- kept --><input disabled name=${'n'} checked><p prop:title="static" attr:data-x="1" onclick="alert(1)" ON:x=${{ handleEvent: (e: Event) => seen.push(e.type) }} class="a ${null}" ref=${null} hidden></p>`,
  );
  const input = box.querySelector('input')!;
  expect([input.disabled, input.name, input.checked]).toEqual([true, 'n', true]);
  const p = box.querySelector('p')!;
  expect(p.title).toBe('static');
  expect(p.getAttribute('data-x')).toBe('1');
  expect(p.getAttribute('class')).toBe('a ');
  expect(p.hidden).toBe(true);
  expect(Array.from(p.attributes, (a) => a.name).sort()).toEqual(['class', 'data-x', 'hidden', 'title']);
  p.dispatchEvent(new Event('x'));
  expect(seen).toEqual(['x']);
  expect(box.firstChild!.nodeType).toBe(8);
  expect(live({ when: () => 1 })).toEqual({ when: 1 });
});

test('a slot the parser drops throws instead of going missing', () => {
  expect(() => html`<p><html lang=${'x'}></html></p>`).toThrow(/@brishstack\/js: html: .*drops it/);
});

test('html, svg and mathml must be called as tagged templates', () => {
  const forged = ['<img src=x onerror="globalThis.pwned=1">'];
  const withRaw = Object.assign(['<b>x</b>'], { raw: ['<b>x</b>'] });
  for (const tag of [html, svg, mathml]) {
    expect(() => tag(forged as unknown as TemplateStringsArray)).toThrow(/tagged template/);
    expect(() => tag(withRaw as unknown as TemplateStringsArray)).toThrow(/tagged template/);
    expect(() => tag(JSON.parse('["<b>x</b>"]'))).toThrow(/tagged template/);
    expect(() => tag('<b>x</b>' as unknown as TemplateStringsArray)).toThrow(
      new TypeError('@brishstack/js: html must be called as a tagged template'),
    );
  }
  expect((html`<b>ok</b>` as Element).textContent).toBe('ok');
  expect((globalThis as { pwned?: unknown }).pwned).toBeUndefined();
});

test('static text that looks like a marker never takes a slot', () => {
  const box = mount(
    () => html`<p title="$bs1$${'a'}" data-x="$bs0$">$bs0$<!--$bs0$--><!--$bs1$-->${'b'}</p><i $bs0="1" $bs1></i>`,
  );
  const p = box.querySelector('p')!;
  expect(p.getAttribute('title')).toBe('$bs1$a');
  expect(p.getAttribute('data-x')).toBe('$bs0$');
  expect(p.textContent).toBe('$bs0$b');
  expect(Array.from(p.childNodes, (n) => n.nodeType)).toEqual([3, 8, 8, 3]);
  expect(box.querySelector('i')!.getAttribute('$bs0')).toBe('1');
});

test('special attribute names match in any case', () => {
  const refs: Element[] = [];
  const box = mount(
    () =>
      html`<p Ref=${(el: Element) => refs.push(el)} CLASS=${'c'} classlist=${{ on: true }} STYLE=${{ color: 'red' }} Prop:title=${'t'} ATTR:data-y=${'y'} USE:x=${(el: Element) => refs.push(el)}></p><select VALUE=${'b'}><option value="a">a</option><option value="b">b</option></select>`,
  );
  const p = box.querySelector('p')!;
  expect(refs).toEqual([p, p]);
  expect(p.className).toBe('c on');
  expect(p.style.color).toBe('red');
  expect(p.title).toBe('t');
  expect(p.getAttribute('data-y')).toBe('y');
  expect(Array.from(p.attributes, (a) => a.name).sort()).toEqual(['class', 'data-y', 'style', 'title']);
  expect(box.querySelector('select')!.value).toBe('b');
});

test('use: with no directive does nothing', () => {
  const box = mount(() => html`<p use:a use:b=${null} use:c=${[undefined, 1]}></p>`);
  expect(box.querySelector('p')!.attributes).toHaveLength(0);
});

test('svg fragments create SVG elements', () => {
  const [r, setR] = signal(2);
  const box = mount(() => html`<svg>${svg`<circle r=${r}/><g><rect viewBox="0 0 1 1" /></g>`}</svg>`);
  const circle = box.querySelector('circle')!;
  expect(circle.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(box.querySelector('rect')!.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(box.querySelector('rect')!.getAttribute('viewBox')).toBe('0 0 1 1');
  expect(circle.getAttribute('r')).toBe('2');
  setR(3);
  expect(circle.getAttribute('r')).toBe('3');
  // happy-dom has no MathML namespace: the browser tests check it.
  const mi = mathml`<mi>${'x'}</mi>` as Element;
  expect(mi.nodeName.toLowerCase()).toBe('mi');
  expect(mi.textContent).toBe('x');
});

test('live makes Show({ when }) and For({ each }) update', () => {
  const [user, setUser] = signal<{ name: string } | null>(null);
  const [list, setList] = signal([1, 2]);
  const props = live({ when: user, each: list }, { fallback: 'nobody' });
  expect(Object.keys(props).sort()).toEqual(['each', 'fallback', 'when']);
  expect(props.when).toBe(null);
  const box = mount(
    () =>
      html`<p>${Show(live({ when: user }, { fallback: 'nobody', children: (u: () => { name: string }) => html`<b>${() => u().name}</b>` }))}</p><ul>${For(live({ each: list }, { children: (n: number) => html`<li>${n}</li>` }))}</ul>`,
  );
  expect(shown(box)).toBe('<p>nobody</p><ul><li>1</li><li>2</li></ul>');
  setUser({ name: 'Ada' });
  setList([3]);
  expect(shown(box)).toBe('<p><b>Ada</b></p><ul><li>3</li></ul>');
});

test('no eval or new Function is used', () => {
  const evil = vi.fn(() => {
    throw new Error('code from strings');
  });
  vi.stubGlobal('eval', evil);
  vi.stubGlobal('Function', evil);
  try {
    const [n, setN] = signal(1);
    const box = mount(() => html`<p class=${() => `c${n()}`} onClick=${() => setN(n() + 1)}>${n}</p>`);
    (box.firstChild as HTMLElement).click();
    expect(shown(box)).toBe('<p class="c2">2</p>');
    expect(evil).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('an explicit prop:innerHTML in a literal parses; one inside ... does not', () => {
  const box = mount(
    () => html`<div prop:innerHTML=${'<b>mine</b>'}></div><div ...=${{ 'prop:innerHTML': '<b>data</b>' }}></div>`,
  );
  expect(shown(box)).toBe('<div><b>mine</b></div><div></div>');
});

test('a literal with an invalid escape throws a SyntaxError that says so', () => {
  // The server's tests expect the same errors.
  const error = new SyntaxError('@brishstack/js: html: invalid escape sequence in the template (such as \\u or \\01)');
  expect(() => html`<p>\u{zz}</p>`).toThrow(error);
  expect(() => html`<p>\01 ${1}</p>`).toThrow(error);
});

test('a live attribute whose value did not change is not written again', () => {
  const [n, setN] = signal(1);
  const [state, setState] = signal<string | undefined>(undefined);
  // Read again when `n` changes, to the same value.
  const titled = () => {
    n();
    return state();
  };
  const writes: string[] = [];
  const set = Element.prototype.setAttribute;
  const remove = Element.prototype.removeAttribute;
  const box = mount(
    () =>
      html`<p class=${() => (n() > 10 ? 'big' : 'small')} data-n="n-${() => Math.min(n(), 2)}" title=${titled}></p>`,
  );
  const p = box.querySelector('p')!;
  p.setAttribute = (name: string, value: string) => {
    writes.push(name);
    set.call(p, name, value);
  };
  p.removeAttribute = (name: string) => {
    writes.push(`-${name}`);
    remove.call(p, name);
  };
  p.hasAttribute = (name: string) => {
    writes.push(`?${name}`);
    return Element.prototype.hasAttribute.call(p, name);
  };
  setN(2);
  expect(writes).toEqual(['data-n']);
  writes.length = 0;
  setN(3);
  expect(writes).toEqual([]);
  setState('on');
  setState(undefined);
  expect(writes).toEqual(['title', '?title', '-title']);
});

test('the first write of a live attribute happens even when its value is undefined', () => {
  const [value] = signal<string | undefined>(undefined);
  const box = mount(() => html`<p prop:custom=${value}></p>`);
  expect(Object.hasOwn(box.querySelector('p')!, 'custom')).toBe(true);
});
