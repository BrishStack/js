import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '../../src/index.js';
import { addEventListener, delegateEvents, render, template } from '../../src/web/index.js';

afterEach(() => {
  document.body.textContent = '';
});

test('real clicks and typing reach delegated handlers, also inside shadow DOM', async () => {
  delegateEvents(['click', 'input', 'keydown']);
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const wrap = template('<div><input><button><span>go</span></button></div>')() as HTMLElement;
  root.appendChild(wrap);
  const input = wrap.firstChild as HTMLInputElement;
  const button = input.nextSibling as HTMLButtonElement;
  const seen: unknown[] = [];
  addEventListener(input, 'input', (e) => seen.push((e.target as HTMLInputElement).value), true);
  addEventListener(input, 'keydown', (e) => seen.push(e.currentTarget), true);
  addEventListener(button, 'click', (e) => seen.push(e.currentTarget), true);
  await userEvent.type(input, 'a');
  await userEvent.click(button);
  expect(seen).toContain('a');
  expect(seen).toContain(input);
  expect(seen.at(-1)).toBe(button);
});

test('a real click on a disabled button runs no handler of the button', async () => {
  delegateEvents(['click']);
  const button = document.body.appendChild(document.createElement('button'));
  button.innerHTML = '<span style="display:block;width:40px;height:20px">x</span>';
  button.disabled = true;
  let own = 0;
  addEventListener(button, 'click', () => own++, true);
  await userEvent.click(button.firstChild as Element, { force: true });
  expect(own).toBe(0);
});

test('a real click that removes its own row still reaches the list', async () => {
  delegateEvents(['click']);
  const calls: string[] = [];
  let dispose!: () => void;
  dispose = render(
    () =>
      createRoot(() => {
        const list = template('<ul><li><button>remove</button></li></ul>')() as HTMLElement;
        const button = list.querySelector('button')!;
        addEventListener(list, 'click', () => calls.push('list'), true);
        addEventListener(
          button,
          'click',
          () => {
            calls.push('button');
            dispose();
          },
          true,
        );
        return list;
      }),
    document.body,
  );
  await userEvent.click(document.querySelector('button')!);
  expect(calls).toEqual(['button', 'list']);
  expect(document.querySelector('ul')).toBeNull();
});

test('mouseenter and focus fire natively from real input', async () => {
  const box = document.body.appendChild(document.createElement('div'));
  const input = box.appendChild(document.createElement('input'));
  const calls: string[] = [];
  const dispose = createRoot((d) => {
    addEventListener(box, 'mouseenter', () => calls.push('mouseenter'));
    addEventListener(input, 'focus', () => calls.push('focus'));
    return d;
  });
  await userEvent.unhover(box);
  await userEvent.click(input);
  expect(calls).toEqual(['mouseenter', 'focus']);
  dispose();
});

test('a slotted element stays the target for handlers on the host and above, as natively', async () => {
  delegateEvents(['click']);
  const wrapper = document.body.appendChild(document.createElement('div'));
  const host = wrapper.appendChild(document.createElement('div'));
  host.attachShadow({ mode: 'open' }).innerHTML = '<div><slot></slot></div>';
  const button = host.appendChild(document.createElement('button'));
  button.textContent = 'go';
  const inside = host.shadowRoot!.firstChild as HTMLElement;
  const native: unknown[] = [];
  const delegated: unknown[] = [];
  for (const el of [button, inside, host, wrapper]) {
    el.addEventListener('click', (e) => native.push(e.target));
    addEventListener(el, 'click', (e) => delegated.push(e.target), true);
  }
  await userEvent.click(button);
  expect(native).toEqual([button, button, button, button]);
  expect(delegated).toEqual(native);
});

test('an element that removes itself inside a shadow root is not shown to ancestors of the host', async () => {
  delegateEvents(['click']);
  const wrapper = document.body.appendChild(document.createElement('div'));
  const host = wrapper.appendChild(document.createElement('div'));
  const button = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('button'));
  button.textContent = 'go';
  let target: unknown;
  addEventListener(button, 'click', () => button.remove(), true);
  addEventListener(wrapper, 'click', (e) => (target = e.target), true);
  await userEvent.click(button);
  expect(target).toBe(host);
});
