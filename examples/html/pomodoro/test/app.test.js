import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const saved = vi.hoisted(() => ({ storage: null, blocked: false }));
vi.mock('../src/lib/storage.js', () => ({
  storage: () => {
    if (saved.blocked) throw new Error('blocked');
    return saved.storage;
  },
}));

function memory(initial) {
  const items = new Map(initial === undefined ? [] : [['pomodoro', initial]]);
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
}

let dispose;
let root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  saved.blocked = false;
});

async function start(storage = memory()) {
  saved.storage = storage;
  const { mount } = await import('../src/app.js');
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root);
  return storage;
}

afterEach(() => {
  dispose();
  root.remove();
  vi.useRealTimers();
});

const $ = (selector) => root.querySelector(selector);
const rows = () => [...root.querySelectorAll('.history-item')];

test('starts, ticks down, pauses and resets', async () => {
  await start();
  expect($('[data-test=clock]').textContent).toBe('25:00');
  $('[data-test=toggle]').click();
  expect($('[data-test=toggle]').textContent.trim()).toBe('Pause');
  vi.advanceTimersByTime(3000);
  expect($('[data-test=clock]').textContent).toBe('24:57');
  $('[data-test=toggle]').click();
  vi.advanceTimersByTime(5000);
  expect($('[data-test=clock]').textContent).toBe('24:57');
  $('[data-test=reset]').click();
  expect($('[data-test=clock]').textContent).toBe('25:00');
});

test('completing a focus session logs it, switches to break, and persists', async () => {
  const storage = await start();
  const input = $('input[name=task]');
  input.value = 'Draft API guide';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  $('[data-test=skip]').click();
  expect($('[data-test=mode]').textContent).toBe('Short break');
  expect($('[data-test=clock]').textContent).toBe('05:00');
  expect(rows()).toHaveLength(1);
  expect(rows()[0].querySelector('.history-task').textContent).toBe('Draft API guide');
  expect($('[data-test=summary]').textContent.trim()).toBe('1 focus · 25 min');

  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect(rows()).toHaveLength(1);
  expect(rows()[0].querySelector('.history-task').textContent).toBe('Draft API guide');
});

test('updates durations and updates the idle clock', async () => {
  await start();
  [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Durations').click();
  const focusInput = $('input[name=duration-focus]');
  focusInput.value = '10';
  focusInput.dispatchEvent(new Event('change', { bubbles: true }));
  expect($('[data-test=clock]').textContent).toBe('10:00');
});

test('handles damaged saved data gracefully', async () => {
  await start(memory('{broken'));
  expect($('[data-test=empty]')).not.toBeNull();
  expect($('[data-test=clock]').textContent).toBe('25:00');
});
