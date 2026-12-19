import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const saved = vi.hoisted(() => ({ storage: null, blocked: false }));
vi.mock('../src/lib/storage.js', () => ({
  storage: () => {
    if (saved.blocked) throw new Error('blocked');
    return saved.storage;
  },
}));

function memory(initial) {
  const items = new Map(initial === undefined ? [] : [['expenses', initial]]);
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
}

let dispose;
let root;

beforeEach(() => {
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
});

const $ = (selector) => root.querySelector(selector);
const rows = () => [...root.querySelectorAll('.expense-row')];

test('shows initial totals and adds/persists a new expense', async () => {
  const storage = await start();
  expect(rows()).toHaveLength(3);
  expect($('[data-test=spent]').textContent).toBe('$151.50');
  expect($('[data-test=remaining]').textContent.trim()).toBe('$648.50');

  const title = $('input[name=title]');
  title.value = 'Coffee';
  title.dispatchEvent(new Event('input', { bubbles: true }));
  const amount = $('input[name=amount]');
  amount.value = '8.50';
  amount.dispatchEvent(new Event('input', { bubbles: true }));
  $('form').requestSubmit();

  expect(rows()).toHaveLength(4);
  expect($('[data-test=spent]').textContent).toBe('$160.00');
  expect($('[data-test=usage]').textContent).toBe('20%');

  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect(rows()).toHaveLength(4);
});

test('filters by category and deletes an expense', async () => {
  await start();
  const foodBtn = [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Food');
  foodBtn.click();
  expect(rows()).toHaveLength(1);
  expect($('[data-test=filtered-total]').textContent.trim()).toBe('Food: $64.50');

  rows()[0].querySelector('button').click();
  expect($('[data-test=empty]')).not.toBeNull();
});
