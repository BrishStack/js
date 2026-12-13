import { afterEach, expect, test, vi } from 'vitest';
import {
  type Accessor,
  createContext,
  For,
  Index,
  Match,
  onCleanup,
  type Renderable,
  render,
  Show,
  Switch,
  signal,
  useContext,
} from '../../src/index.js';
import { createComponent } from '../../src/web/index.js';
import { produce, store } from '../../src/store/index.js';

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
  return node;
}

const texts = (box: Element) => Array.from(box.children, (n) => n.textContent);

test('Show re-creates its branch only when truthiness flips (count component runs)', () => {
  const [count, setCount] = signal(0);
  let child = 0;
  let fallback = 0;
  let cleaned = 0;
  const Child = () => {
    child++;
    onCleanup(() => cleaned++);
    return el('b', 'yes');
  };
  const Fallback = () => {
    fallback++;
    return el('i', 'no');
  };
  const box = mount(() =>
    Show({
      get when() {
        return count();
      },
      get fallback() {
        return Fallback();
      },
      get children() {
        return Child();
      },
    }),
  );
  expect([box.innerHTML, child, fallback]).toEqual(['<i>no</i>', 0, 1]);
  setCount(1);
  expect([box.innerHTML, child, fallback]).toEqual(['<b>yes</b>', 1, 1]);
  const node = box.firstChild;
  setCount(2);
  expect([child, cleaned]).toEqual([1, 0]);
  expect(box.firstChild).toBe(node);
  setCount(0);
  expect([box.innerHTML, child, fallback, cleaned]).toEqual(['<i>no</i>', 1, 2, 1]);
});

test('Show without a fallback renders nothing, and comes back between its siblings', () => {
  const [on, setOn] = signal(false);
  const box = mount(() => [
    el('a'),
    Show({
      get when() {
        return on();
      },
      children: el('b'),
    }),
    el('i'),
  ]);
  expect(box.innerHTML).toBe('<a></a><i></i>');
  setOn(true);
  expect(box.innerHTML).toBe('<a></a><b></b><i></i>');
  setOn(false);
  expect(box.innerHTML).toBe('<a></a><i></i>');
});

test('Show callback receives an accessor that updates without re-creating', () => {
  const [user, setUser] = signal<{ name: string } | null>({ name: 'Ada' });
  let runs = 0;
  let read!: Accessor<{ name: string }>;
  const box = mount(() =>
    Show({
      get when() {
        return user();
      },
      children: (u) => {
        runs++;
        read = u;
        const p = el('p');
        return [p, () => u().name];
      },
    }),
  );
  const p = box.firstChild;
  expect([box.textContent, runs]).toEqual(['Ada', 1]);
  setUser({ name: 'Grace' });
  expect([box.textContent, runs]).toEqual(['Grace', 1]);
  expect(box.firstChild).toBe(p);
  // Removing the branch must not run its readers against the falsy value.
  setUser(null);
  expect([box.textContent, runs]).toEqual(['', 1]);
  expect(read()).toEqual({ name: 'Grace' });
});

test('a zero-argument function child is a live renderable', () => {
  const [n, setN] = signal(1);
  const box = mount(() => [
    Show({ when: true, children: () => `a${n()}` }),
    Show({
      when: true,
      get children() {
        return `b${n()}`;
      },
    }),
    Show({
      when: false,
      children: 'x',
      get fallback() {
        return `c${n()}`;
      },
    }),
  ]);
  expect(box.textContent).toBe('a1b1c1');
  setN(2);
  expect(box.textContent).toBe('a2b2c2');
});

test('context reaches components created inside control flow', () => {
  const Theme = createContext('light');
  const read = () => el('i', useContext(Theme));
  const box = mount(
    () =>
      // `Provider` is typed to return unknown.
      Theme.Provider({
        value: 'dark',
        get children() {
          return [
            Show({ when: true, children: () => read() }),
            Switch({ children: Match({ when: true, children: () => read() }) }),
            For({ each: [1], children: () => () => read() }),
          ];
        },
      }) as Renderable,
  );
  expect(texts(box)).toEqual(['dark', 'dark', 'dark']);
});

test('Switch renders the first truthy Match and switches as conditions change; fallback when none', () => {
  const [a, setA] = signal(0);
  const [b, setB] = signal(0);
  const runs = { a: 0, b: 0 };
  let bReads = 0;
  const box = mount(() =>
    Switch({
      get fallback() {
        return el('i', 'none');
      },
      get children() {
        return [
          Match({
            get when() {
              return a();
            },
            children: (v) => {
              runs.a++;
              return [el('b', 'A'), () => v()];
            },
          }),
          Match({
            get when() {
              bReads++;
              return b();
            },
            get children() {
              runs.b++;
              return el('u', 'B');
            },
          }),
        ];
      },
    }),
  );
  expect([box.textContent, runs.a, runs.b]).toEqual(['none', 0, 0]);
  setB(1);
  expect([box.textContent, runs.a, runs.b]).toEqual(['B', 0, 1]);
  bReads = 0;
  setA(5);
  expect([box.textContent, runs.a, runs.b]).toEqual(['A5', 1, 1]);
  // Later conditions are not read while an earlier one matches.
  expect(bReads).toBe(0);
  setA(6);
  setB(2);
  expect([box.textContent, runs.a, runs.b]).toEqual(['A6', 1, 1]);
  setA(0);
  expect([box.textContent, runs.a, runs.b]).toEqual(['B', 1, 2]);
  setB(0);
  expect(box.textContent).toBe('none');
});

test('For keeps rows on reorder, disposes removed rows, shows fallback for empty', () => {
  const [list, setList] = signal<string[] | null | undefined | false>(['a', 'b', 'c']);
  const runs: string[] = [];
  const cleaned: string[] = [];
  const box = mount(() =>
    For({
      get each() {
        return list();
      },
      get fallback() {
        return el('i', 'empty');
      },
      children: (item, index) => {
        runs.push(item);
        onCleanup(() => cleaned.push(item));
        const li = el('li');
        li.append(item);
        return [li, () => el('s', String(index()))];
      },
    }),
  );
  const items = () => Array.from(box.querySelectorAll('li'));
  const [a, b, c] = items();
  expect(box.textContent).toBe('a0b1c2');
  setList(['c', 'a', 'b']);
  expect(box.textContent).toBe('c0a1b2');
  expect(items()).toEqual([c, a, b]);
  setList(['c', 'b']);
  expect([box.textContent, cleaned]).toEqual(['c0b1', ['a']]);
  expect(runs).toEqual(['a', 'b', 'c']);
  for (const empty of [[], null, undefined, false as const]) {
    setList(empty);
    expect(box.innerHTML).toBe('<i>empty</i>');
  }
  setList(['d']);
  expect([box.textContent, runs.length]).toEqual(['d0', 4]);
});

test('For with a key reuses the row of a new object with the same key', () => {
  const [list, setList] = signal([{ id: 1 }, { id: 2 }]);
  let runs = 0;
  const box = mount(() =>
    For({
      get each() {
        return list();
      },
      key: (item) => item.id,
      children: (item) => {
        runs++;
        return el('li', String(item.id));
      },
    }),
  );
  const [one, two] = box.children;
  setList([{ id: 2 }, { id: 1 }]);
  expect([...box.children]).toEqual([two, one]);
  expect(runs).toBe(2);
});

test('For over a store array reacts to push, splice and reorder', () => {
  const [state, set] = store({ items: ['a', 'b'] });
  let runs = 0;
  const box = mount(() =>
    For({
      get each() {
        return state.items;
      },
      children: (item) => {
        runs++;
        return el('li', item);
      },
    }),
  );
  set(
    'items',
    produce<string[]>((items) => {
      items.push('c');
    }),
  );
  expect([texts(box), runs]).toEqual([['a', 'b', 'c'], 3]);
  set(
    'items',
    produce<string[]>((items) => {
      items.splice(1, 1);
    }),
  );
  expect([texts(box), runs]).toEqual([['a', 'c'], 3]);
  set(
    'items',
    produce<string[]>((items) => {
      items.reverse();
    }),
  );
  expect([texts(box), runs]).toEqual([['c', 'a'], 3]);
});

test('Index keeps position rows and updates the item accessor', () => {
  const [list, setList] = signal(['a', 'b']);
  const positions: number[] = [];
  const box = mount(() =>
    Index({
      get each() {
        return list();
      },
      fallback: 'empty',
      children: (item, i) => {
        positions.push(i);
        const li = el('li');
        return [li, () => `${i}${item()}`];
      },
    }),
  );
  const first = box.firstChild;
  expect(box.textContent).toBe('0a1b');
  setList(['b', 'a', 'c']);
  expect([box.textContent, positions]).toEqual(['0b1a2c', [0, 1, 2]]);
  expect(box.firstChild).toBe(first);
  setList([]);
  expect(box.textContent).toBe('empty');
});

test('a row that returns a live accessor updates alone', () => {
  const [a, setA] = signal('a');
  let other = 0;
  const box = mount(() =>
    For({
      each: [a, () => 'z'],
      children: (read) => () => {
        if (read !== a) other++;
        return el('li', read());
      },
    }),
  );
  setA('b');
  expect([texts(box), other]).toEqual([['b', 'z'], 1]);
});

test('a zero-argument function passed as when or each warns in development', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const [on] = signal(false);
    mount(() => [
      Show({ when: on, children: '' }),
      Switch({ children: Match({ when: on, children: '' }) }),
      For({ each: on as never, children: () => '' }),
      Index({ each: on as never, children: () => '' }),
    ]);
    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages.map((m) => /<(\w+)>/.exec(m)?.[1])).toEqual(['Show', 'Match', 'For', 'Index']);
    expect(messages[0]).toContain('@brishstack/js');
    warn.mockClear();
    mount(() => [Show({ when: (_: number) => 0, children: '' }), For({ each: [], children: () => '' })]);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    warn.mockRestore();
  }
});

/** A multi-root row or branch, as `template()` gives for markup with several roots. */
function pair(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  fragment.append(el('i', text), el('u', text));
  return fragment;
}

test('For keeps the nodes of multi-root rows through reorder, append and remove', () => {
  const [list, setList] = signal(['a', 'b']);
  const box = mount(() =>
    For({
      get each() {
        return list();
      },
      children: pair,
    }),
  );
  const [ia, ua, ib, ub] = box.children;
  setList(['b', 'a']);
  expect([...box.children]).toEqual([ib, ub, ia, ua]);
  setList(['b', 'a', 'c']);
  expect(box.textContent).toBe('bbaacc');
  expect([...box.children].slice(0, 4)).toEqual([ib, ub, ia, ua]);
  setList(['a', 'c']);
  expect(box.textContent).toBe('aacc');
  expect([...box.children].slice(0, 2)).toEqual([ia, ua]);
});

test('Index keeps the nodes of multi-root rows, and For its multi-root fallback', () => {
  const [list, setList] = signal(['a']);
  const box = mount(() => [
    Index({
      get each() {
        return list();
      },
      fallback: pair('-'),
      children: (item) => pair(item()),
    }),
    For({ each: [], fallback: pair('f'), children: () => null }),
    () => list().length,
  ]);
  const [i, u] = box.children;
  setList(['b', 'c']);
  expect(box.textContent).toBe('aaccff2');
  expect([...box.children].slice(0, 2)).toEqual([i, u]);
  setList([]);
  expect(box.textContent).toBe('--ff0');
  setList(['d']);
  expect(box.textContent).toBe('ddff1');
});

test('Show keeps a multi-root branch beside a live sibling', () => {
  const [on, setOn] = signal(true);
  const [n, setN] = signal(0);
  const box = mount(() => [
    Show({
      get when() {
        return on();
      },
      get fallback() {
        return pair('n');
      },
      get children() {
        return pair('y');
      },
    }),
    () => n(),
  ]);
  const [i, u] = box.children;
  setN(1);
  expect([...box.children]).toEqual([i, u]);
  expect(box.textContent).toBe('yy1');
  setOn(false);
  setN(2);
  expect(box.textContent).toBe('nn2');
  setOn(true);
  setN(3);
  expect(box.textContent).toBe('yy3');
});

test('a Show child made with createComponent is created once', () => {
  const [n, setN] = signal(0);
  let runs = 0;
  const Child = () => {
    runs++;
    n();
    return el('b', 'child');
  };
  const box = mount(() =>
    Show({
      when: true,
      get children() {
        return createComponent(Child, {});
      },
    }),
  );
  setN(1);
  setN(2);
  expect([runs, box.textContent]).toEqual([1, 'child']);
});
