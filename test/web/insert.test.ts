import { expect, test } from 'vitest';
import { createRoot, signal } from '../../src/index.js';
import { insert, type Renderable } from '../../src/web/index.js';

function el(tag: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The parent's children as short labels: element tag (with its text) or "#text". */
function shape(parent: Node): string[] {
  return Array.from(parent.childNodes, (n) =>
    n.nodeType === 3 ? `"${n.textContent}"` : n.nodeType === 8 ? '<!>' : `${(n as Element).tagName.toLowerCase()}`,
  );
}

/** A parent with fixed siblings around a marker: <head/>, marker comment, <tail/>. */
function region() {
  const parent = el('div');
  const head = el('header');
  const marker = document.createComment('');
  const tail = el('footer');
  parent.append(head, marker, tail);
  return { parent, head, marker, tail };
}

test('insert text, number; null/undefined/boolean render nothing', () => {
  const parent = el('div');
  insert(parent, 'hello');
  insert(parent, 42);
  insert(parent, 0);
  insert(parent, null);
  insert(parent, undefined);
  insert(parent, true);
  insert(parent, false);
  expect(shape(parent)).toEqual(['"hello"', '"42"', '"0"']);
  expect(parent.childNodes[0]).toBeInstanceOf(Text);
});

test('markup in a string is text, not elements', () => {
  const parent = el('div');
  insert(parent, '<img src=x onerror="alert(1)"><b>bold</b>');
  expect(parent.children).toHaveLength(0);
  expect(parent.childNodes).toHaveLength(1);
  expect(parent.textContent).toBe('<img src=x onerror="alert(1)"><b>bold</b>');
});

test('a static node is appended; a static array appends all of its items in order', () => {
  const parent = el('div');
  const a = el('a');
  insert(parent, a);
  insert(parent, ['x', el('b'), 1, null, [el('i')]]);
  expect(shape(parent)).toEqual(['a', '"x"', 'b', '"1"', 'i']);
  expect(parent.firstChild).toBe(a);
});

test('an accessor updates only the text node (same node identity)', () => {
  const { parent, head, marker, tail } = region();
  const [text, setText] = signal<string | number>('one');
  createRoot(() => insert(parent, text, marker));
  const node = parent.childNodes[1]!;
  expect(node).toBeInstanceOf(Text);
  expect(shape(parent)).toEqual(['header', '"one"', '<!>', 'footer']);

  setText('two');
  expect(parent.childNodes[1]).toBe(node);
  expect(node.textContent).toBe('two');
  setText(3);
  expect(parent.childNodes[1]).toBe(node);
  expect(node.textContent).toBe('3');
  expect(parent.firstChild).toBe(head);
  expect(parent.lastChild).toBe(tail);
  expect(parent.childNodes).toHaveLength(4);
});

test('text → element → array → nothing → text transitions leave exactly the expected children, before the marker', () => {
  const { parent, head, marker, tail } = region();
  const [value, setValue] = signal<Renderable>('text');
  createRoot(() => insert(parent, value, marker));
  expect(shape(parent)).toEqual(['header', '"text"', '<!>', 'footer']);

  const span = el('span');
  setValue(span);
  expect(shape(parent)).toEqual(['header', 'span', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(span);

  const b = el('b');
  setValue([span, 'mid', b]);
  expect(shape(parent)).toEqual(['header', 'span', '"mid"', 'b', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(span);
  expect(parent.childNodes[3]).toBe(b);

  setValue(null);
  expect(shape(parent)).toEqual(['header', '<!>', 'footer']);

  setValue('again');
  expect(shape(parent)).toEqual(['header', '"again"', '<!>', 'footer']);

  setValue([b]);
  expect(shape(parent)).toEqual(['header', 'b', '<!>', 'footer']);
  setValue(span);
  expect(shape(parent)).toEqual(['header', 'span', '<!>', 'footer']);
  setValue([span, b]);
  expect(shape(parent)).toEqual(['header', 'span', 'b', '<!>', 'footer']);
  setValue(b);
  expect(shape(parent)).toEqual(['header', 'b', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(b);
  setValue('t');
  setValue(['u', 'v']);
  expect(shape(parent)).toEqual(['header', '"u"', '"v"', '<!>', 'footer']);
  setValue(false);
  expect(shape(parent)).toEqual(['header', '<!>', 'footer']);
  setValue(7);
  expect(shape(parent)).toEqual(['header', '"7"', '<!>', 'footer']);
  expect(parent.firstChild).toBe(head);
  expect(parent.childNodes[2]).toBe(marker);
  expect(parent.lastChild).toBe(tail);
});

test('nested and empty arrays', () => {
  const { parent, marker } = region();
  const a = el('a');
  const b = el('b');
  const i = el('i');
  const [value, setValue] = signal<Renderable>([[a, [], [[b]]], [], null, [[i]]]);
  createRoot(() => insert(parent, value, marker));
  expect(shape(parent)).toEqual(['header', 'a', 'b', 'i', '<!>', 'footer']);

  setValue([]);
  expect(shape(parent)).toEqual(['header', '<!>', 'footer']);
  setValue([[], [[]]]);
  expect(shape(parent)).toEqual(['header', '<!>', 'footer']);
  setValue([[i], a]);
  expect(shape(parent)).toEqual(['header', 'i', 'a', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(i);
  expect(parent.childNodes[2]).toBe(a);
});

test('accessors nested in values resolve inside the effect and stay live', () => {
  const { parent, marker } = region();
  const [inner, setInner] = signal('x');
  createRoot(() => insert(parent, () => () => ['a', inner, () => [el('b')]], marker));
  expect(shape(parent)).toEqual(['header', '"a"', '"x"', 'b', '<!>', 'footer']);
  const a = parent.childNodes[1];
  setInner('y');
  expect(shape(parent)).toEqual(['header', '"a"', '"y"', 'b', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(a); // unchanged text in an array keeps its node
});

test('a static array holding an accessor stays live', () => {
  const parent = el('div');
  const [n, setN] = signal(1);
  createRoot(() => insert(parent, ['n=', n]));
  expect(parent.textContent).toBe('n=1');
  setN(2);
  expect(parent.textContent).toBe('n=2');
});

test('the same node appearing twice moves, not duplicates', () => {
  const { parent, marker } = region();
  const a = el('a');
  const b = el('b');
  const [value, setValue] = signal<Renderable>([a, b, a]);
  createRoot(() => insert(parent, value, marker));
  expect(shape(parent)).toEqual(['header', 'b', 'a', '<!>', 'footer']);
  setValue([b, a, b, a]);
  expect(shape(parent)).toEqual(['header', 'b', 'a', '<!>', 'footer']);
  setValue([a]);
  expect(shape(parent)).toEqual(['header', 'a', '<!>', 'footer']);
  expect(parent.childNodes[1]).toBe(a);

  // One node inserted by two inserts lives where it was inserted last.
  const other = el('section');
  const shared = el('em');
  const [here, setHere] = signal<Renderable>(shared);
  createRoot(() => insert(parent, here, marker));
  createRoot(() => insert(other, shared));
  expect(shared.parentNode).toBe(other);
  setHere('replaced');
  expect(shared.parentNode).toBe(other); // the first insert does not tear it out of its new home
  expect(shape(parent)).toEqual(['header', 'a', '"replaced"', '<!>', 'footer']);
});

test('array reorder moves existing nodes (identity kept)', () => {
  const { parent, head, marker, tail } = region();
  const nodes = Array.from({ length: 6 }, (_, k) => el('li', String(k)));
  const [list, setList] = signal<Node[]>(nodes);
  createRoot(() => insert(parent, list, marker));

  const order = (ids: number[]) => {
    setList(ids.map((k) => nodes[k]!));
    const items = Array.from(parent.childNodes).slice(1, -2);
    expect(items).toHaveLength(ids.length);
    for (let at = 0; at < ids.length; at++) expect(items[at]).toBe(nodes[ids[at]!]);
    expect(parent.firstChild).toBe(head);
    expect(parent.childNodes[ids.length + 1]).toBe(marker);
    expect(parent.lastChild).toBe(tail);
  };

  order([5, 4, 3, 2, 1, 0]); // reverse
  order([0, 1, 2, 3, 4, 5]);
  order([0, 4, 2, 3, 1, 5]); // swap rows 1 and 4
  order([4, 0, 2, 3, 1, 5]);
  order([0, 2, 3, 1, 5]); // remove one in the middle
  order([0, 2, 4, 3, 1, 5]); // insert one in the middle
  order([2, 3, 1, 5]); // drop a prefix
  order([0, 4, 2, 3, 1, 5]); // grow a prefix
  order([0, 4, 2]); // drop a suffix
  order([0, 4, 2, 3, 1, 5]); // grow a suffix
  order([3, 1, 5, 0, 4, 2]); // rotate
  order([1, 0]);
  order([]);
  order([2, 0, 1]);
});

test('array reconciliation matches the expected order for random permutations, insertions and removals', () => {
  const pool = Array.from({ length: 12 }, (_, k) => el('p', String(k)));
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (const withMarker of [true, false]) {
    // With a marker: <header>, items, marker, <footer>. Without one: <header>, items (or the
    // empty placeholder), and the marker and <footer> appended after the insert was created.
    const parent = el('div');
    const head = el('header');
    const marker = document.createComment('');
    const tail = el('footer');
    parent.append(head);
    if (withMarker) parent.append(marker, tail);
    const [list, setList] = signal<Node[]>([]);
    createRoot(() => insert(parent, list, withMarker ? marker : undefined));
    if (!withMarker) parent.append(marker, tail);
    for (let round = 0; round < 300; round++) {
      const next = pool.filter(() => random() < (round % 10 === 0 ? 0.05 : 0.6)).sort(() => random() - 0.5);
      setList(next);
      const children = Array.from(parent.childNodes);
      const placeholder = !withMarker && next.length === 0;
      const expected: Node[] = [head, ...next, ...(placeholder ? [children[1]!] : []), marker, tail];
      expect(children).toEqual(expected);
      for (let k = 0; k < expected.length; k++) expect(children[k]).toBe(expected[k]);
      if (placeholder) expect(children[1]!.nodeType === 3 && children[1]!.textContent === '').toBe(true);
    }
  }
});

test('without a marker, insert keeps its content in place and leaves unrelated siblings alone', () => {
  const parent = el('div');
  const before = el('header');
  parent.append(before);
  const [value, setValue] = signal<Renderable>('a');
  createRoot(() => insert(parent, value));
  const after = el('footer');
  parent.append(after);
  expect(shape(parent)).toEqual(['header', '"a"', 'footer']);

  setValue([el('i'), el('b')]);
  expect(shape(parent)).toEqual(['header', 'i', 'b', 'footer']);
  setValue(el('s'));
  expect(shape(parent)).toEqual(['header', 's', 'footer']);
  setValue([el('u')]);
  expect(shape(parent)).toEqual(['header', 'u', 'footer']);
  setValue(null);
  expect(shape(parent)).toEqual(['header', '""', 'footer']);
  setValue('back');
  expect(shape(parent)).toEqual(['header', '"back"', 'footer']);
  expect(parent.firstChild).toBe(before);
  expect(parent.lastChild).toBe(after);
});

test('a fragment value inserts its children and tracks them as its content', () => {
  const { parent, marker } = region();
  const make = (...tags: string[]) => {
    const fragment = document.createDocumentFragment();
    for (const tag of tags) fragment.append(el(tag));
    return fragment;
  };
  const [value, setValue] = signal<Renderable>(make('a', 'b'));
  createRoot(() => insert(parent, value, marker));
  expect(shape(parent)).toEqual(['header', 'a', 'b', '<!>', 'footer']);
  setValue(make('i'));
  expect(shape(parent)).toEqual(['header', 'i', '<!>', 'footer']);
  setValue(make());
  expect(shape(parent)).toEqual(['header', '<!>', 'footer']);
  setValue([make('s', 'u'), 'x']);
  expect(shape(parent)).toEqual(['header', 's', 'u', '"x"', '<!>', 'footer']);
});

test('disposing the owner stops the effects', () => {
  const parent = el('div');
  const [text, setText] = signal('a');
  const dispose = createRoot((d) => {
    insert(parent, text);
    return d;
  });
  const node = parent.firstChild!;
  dispose();
  setText('b');
  expect(node.textContent).toBe('a');
  expect(parent.childNodes).toHaveLength(1);
});

test('an insert disposed while its accessor runs writes nothing more', () => {
  const parent = el('div');
  const [value, setValue] = signal<string>('a');
  let dispose!: () => void;
  createRoot((d) => {
    dispose = d;
    insert(parent, () => {
      const v = value();
      if (v === 'stop') dispose();
      return [v, el('b')];
    });
  });
  expect(shape(parent)).toEqual(['"a"', 'b']);
  setValue('stop');
  expect(shape(parent)).toEqual(['"a"', 'b']);
});

test('a Text node passed in is replaced, never edited, when a string follows it', () => {
  const parent = el('div');
  const mine = document.createTextNode('mine');
  const [value, setValue] = signal<Renderable>([mine]);
  createRoot(() => insert(parent, value));
  expect(parent.firstChild).toBe(mine);
  setValue('next');
  expect(mine.data).toBe('mine');
  expect(parent.textContent).toBe('next');
  expect(parent.firstChild).not.toBe(mine);
  setValue(mine);
  setValue('again');
  expect(mine.data).toBe('mine');
  expect(parent.textContent).toBe('again');
});

test('a caller Text node is never reused for an equal string', () => {
  const parent = el('div');
  const u = document.createTextNode('x');
  const b = el('b');
  const [value, setValue] = signal<Renderable>([u, b]);
  createRoot(() => insert(parent, value));
  setValue(['x', b, u]);
  expect(shape(parent)).toEqual(['"x"', 'b', '"x"']);
  expect(parent.firstChild).not.toBe(u);
  expect(parent.lastChild).toBe(u);
  setValue(['x', b]);
  expect(shape(parent)).toEqual(['"x"', 'b']);
  expect(parent.firstChild).not.toBe(u);
  expect(u.parentNode).toBe(null);
});

test('a markerless insert that renders nothing keeps its place for content that comes back', () => {
  const parent = el('div');
  const [a, setA] = signal<Renderable>('A');
  const [b] = signal<Renderable>('B');
  createRoot(() => {
    insert(parent, a);
    insert(parent, b);
  });
  const sibling = el('hr');
  parent.append(sibling);
  expect(shape(parent)).toEqual(['"A"', '"B"', 'hr']);

  setA(null);
  expect(shape(parent)).toEqual(['""', '"B"', 'hr']);
  setA('A2');
  expect(shape(parent)).toEqual(['"A2"', '"B"', 'hr']);

  const i = el('i');
  const s = el('s');
  for (const [next, expected] of [
    [[], ['""', '"B"', 'hr']],
    [
      [i, s],
      ['i', 's', '"B"', 'hr'],
    ],
    [false, ['""', '"B"', 'hr']],
    [i, ['i', '"B"', 'hr']],
    [undefined, ['""', '"B"', 'hr']],
    [document.createDocumentFragment(), ['""', '"B"', 'hr']],
    [
      ['x', 'y'],
      ['"x"', '"y"', '"B"', 'hr'],
    ],
    [
      [null, [[]]],
      ['""', '"B"', 'hr'],
    ],
    ['z', ['"z"', '"B"', 'hr']],
  ] as [Renderable, string[]][]) {
    setA(next);
    expect(shape(parent)).toEqual(expected);
    expect(parent.lastChild).toBe(sibling);
  }
});

test('a markerless live insert that starts empty holds its place from the start', () => {
  const parent = el('div');
  const [a, setA] = signal<Renderable>(null);
  createRoot(() => {
    insert(parent, a);
    insert(parent, 'B');
  });
  setA('A');
  expect(shape(parent)).toEqual(['"A"', '"B"']);
});

test('a text insert disposed while its accessor runs leaves its text as it was', () => {
  const parent = el('div');
  const [value, setValue] = signal('a');
  let dispose!: () => void;
  createRoot((d) => {
    dispose = d;
    insert(parent, () => {
      const v = value();
      if (v === 'stop') dispose();
      return v;
    });
  });
  const node = parent.firstChild!;
  setValue('stop');
  expect(parent.firstChild).toBe(node);
  expect(node.textContent).toBe('a');
});

test('a fragment in an array keeps its nodes when the array is inserted again', () => {
  const parent = el('div');
  const fragment = document.createDocumentFragment();
  fragment.append(el('i'), el('u'));
  const [n, setN] = signal(0);
  createRoot(() => insert(parent, [fragment, () => n()]));
  const [i, u] = parent.childNodes;
  setN(1);
  expect(shape(parent)).toEqual(['i', 'u', '"1"']);
  expect([parent.childNodes[0], parent.childNodes[1]]).toEqual([i, u]);
});

test('a cached fragment returned by an accessor keeps its nodes', () => {
  const parent = el('div');
  const fragment = document.createDocumentFragment();
  fragment.append(el('i'), el('u'));
  const [on, setOn] = signal(true);
  createRoot(() => insert(parent, () => (on() ? fragment : null)));
  setOn(false);
  expect(shape(parent)).toEqual(['""']);
  setOn(true);
  expect(shape(parent)).toEqual(['i', 'u']);
});

let seenByElement: () => unknown = () => null;
customElements.define(
  'bs-reads-signal',
  class extends HTMLElement {
    connectedCallback() {
      seenByElement();
    }
  },
);

test('signals read by handlers during a reorder do not subscribe the insert', () => {
  const parent = document.body.appendChild(el('div'));
  const [other, setOther] = signal(0);
  seenByElement = other;
  const input = document.createElement('input');
  input.addEventListener('focus', () => void other());
  input.addEventListener('blur', () => void other());
  const element = document.createElement('bs-reads-signal');
  const [order, setOrder] = signal([input, element, el('b')]);
  let runs = 0;
  const dispose = createRoot((d) => {
    insert(parent, () => {
      runs++;
      return order();
    });
    return d;
  });
  input.focus();
  setOrder([element, order()[2] as HTMLElement, input]);
  expect(runs).toBe(2);
  setOther(1);
  expect(runs).toBe(2);
  dispose();
  parent.remove();
});
