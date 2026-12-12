import { expect, test, vi } from 'vitest';
import { onCleanup, renderEffect, signal } from '../../src/index.js';
import { insert, render, template } from '../../src/web/index.js';

test('render mounts the result of code in the container', () => {
  const container = document.createElement('div');
  const [count, setCount] = signal(1);
  const row = template('<p>Total: </p>');
  render(() => {
    const p = row();
    insert(p, () => count() * 2);
    return p;
  }, container);
  expect(container.innerHTML).toBe('<p>Total: 2</p>');
  const text = container.firstChild!.lastChild;
  setCount(5);
  expect(container.innerHTML).toBe('<p>Total: 10</p>');
  expect(container.firstChild!.lastChild).toBe(text);
});

test('render does not track what code reads directly (components run once)', () => {
  const container = document.createElement('div');
  const [count, setCount] = signal(1);
  const code = vi.fn(() => `count ${count()}`);
  render(code, container);
  setCount(2);
  expect(code).toHaveBeenCalledTimes(1);
  expect(container.textContent).toBe('count 1');
});

test('render returns dispose; calling it twice is safe; effects inside are dead after dispose', () => {
  const container = document.createElement('div');
  const [count, setCount] = signal(0);
  const runs: number[] = [];
  const cleanup = vi.fn();
  const dispose = render(() => {
    renderEffect(() => {
      runs.push(count());
    });
    onCleanup(cleanup);
    return () => `n=${count()}`;
  }, container);
  expect(container.textContent).toBe('n=0');
  setCount(1);
  expect(runs).toEqual([0, 1]);

  dispose();
  expect(container.childNodes).toHaveLength(0);
  expect(cleanup).toHaveBeenCalledTimes(1);
  setCount(2);
  expect(runs).toEqual([0, 1]);
  expect(container.childNodes).toHaveLength(0);

  expect(() => dispose()).not.toThrow();
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(container.childNodes).toHaveLength(0);
});

test('dispose during a running effect leaves the container empty', () => {
  const container = document.createElement('div');
  const [value, setValue] = signal('a');
  let dispose!: () => void;
  dispose = render(
    () => () => {
      const v = value();
      if (v === 'stop') dispose();
      return [document.createElement('b'), v];
    },
    container,
  );
  expect(container.innerHTML).toBe('<b></b>a');
  setValue('stop');
  expect(container.childNodes).toHaveLength(0);
  setValue('later');
  expect(container.childNodes).toHaveLength(0);
});

test('render appends after existing children and dispose empties the container', () => {
  const container = document.createElement('div');
  container.append(document.createElement('hr'));
  const dispose = render(() => 'text', container);
  expect(container.innerHTML).toBe('<hr>text');
  dispose();
  expect(container.innerHTML).toBe('');
});

test('dispose empties the container, the empty placeholder of a markerless insert included', () => {
  const container = document.createElement('div');
  const [show, setShow] = signal(true);
  const dispose = render(() => () => (show() ? 'on' : null), container);
  setShow(false);
  expect(container.childNodes).toHaveLength(1);
  expect(container.textContent).toBe('');
  dispose();
  expect(container.childNodes).toHaveLength(0);
  setShow(true);
  expect(container.childNodes).toHaveLength(0);
});
