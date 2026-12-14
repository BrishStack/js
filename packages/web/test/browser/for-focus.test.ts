import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { For, Show } from '@brishstack/js';
import { render } from '../../src/index.js';
import { signal } from '@brishstack/signals';
import { addEventListener, delegateEvents } from '../../src/index.js';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  document.body.textContent = '';
});

function row(name: string): HTMLInputElement {
  const input = document.createElement('input');
  input.name = name;
  return input;
}

test('an input focused in a moved row keeps focus and typed text', async () => {
  const [list, setList] = signal(['a', 'b', 'c', 'd']);
  dispose = render(
    () =>
      For({
        get each() {
          return list();
        },
        children: (name) => {
          const li = document.createElement('li');
          li.append(row(name));
          return li;
        },
      }),
    document.body,
  );
  for (const [name, order] of [
    ['a', ['b', 'c', 'd', 'a']],
    ['d', ['d', 'b', 'c', 'a']],
    ['b', ['a', 'c', 'b', 'd']],
    ['c', ['d', 'c', 'b', 'a']],
  ] as const) {
    const input = document.querySelector<HTMLInputElement>(`[name=${name}]`)!;
    input.value = '';
    await userEvent.type(input, 'hello');
    input.setSelectionRange(1, 3);
    setList([...order]);
    expect(Array.from(document.querySelectorAll('input'), (i) => i.name)).toEqual(order);
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(['hello', 1, 3]);
  }
});

test('focus is kept inside a shadow root too', () => {
  const [list, setList] = signal(['a', 'b']);
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const box = root.appendChild(document.createElement('div'));
  dispose = render(
    () =>
      For({
        get each() {
          return list();
        },
        children: row,
      }),
    box,
  );
  const input = box.querySelector<HTMLInputElement>('[name=a]')!;
  input.focus();
  setList(['b', 'a']);
  expect(root.activeElement).toBe(input);
});

test("a row's delete button removes it cleanly", async () => {
  delegateEvents(['click']);
  const [list, setList] = signal(['a', 'b']);
  const [open, setOpen] = signal<{ label: string } | null>({ label: 'close' });
  const seen: string[] = [];
  const errors: unknown[] = [];
  const onError = (e: ErrorEvent) => errors.push(e.error);
  window.addEventListener('error', onError);
  dispose = render(
    () => [
      For({
        get each() {
          return list();
        },
        children: (name, index) => {
          const button = document.createElement('button');
          button.textContent = name;
          addEventListener(
            button,
            'click',
            () => {
              setList((l) => l.filter((n) => n !== name));
              seen.push(`${name}${index()}`);
            },
            true,
          );
          return button;
        },
      }),
      Show({
        get when() {
          return open();
        },
        children: (o) => {
          const button = document.createElement('button');
          button.id = 'close';
          button.textContent = 'x';
          addEventListener(
            button,
            'click',
            () => {
              setOpen(null);
              seen.push(o().label);
            },
            true,
          );
          return button;
        },
      }),
    ],
    document.body,
  );
  await userEvent.click(document.querySelector('button')!);
  await userEvent.click(document.querySelector('#close')!);
  window.removeEventListener('error', onError);
  expect(seen).toEqual(['a0', 'close']);
  expect(errors).toEqual([]);
  expect(document.body.textContent).toBe('b');
});
