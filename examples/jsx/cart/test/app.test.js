import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The app reads its storage from this module: here it reads what each test gives it.
const saved = vi.hoisted(() => ({ storage: null }));
vi.mock('../src/lib/storage.ts', () => ({ storage: () => saved.storage }));

function memory() {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), items };
}

let dispose;
let root;

beforeEach(() => {
  // The state lives in modules: each test loads them anew.
  vi.resetModules();
});

/** Open the shop, as a fresh page load would, on `storage`. */
async function start(storage = memory()) {
  saved.storage = storage;
  const { mount } = await import('../src/app.tsx');
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root);
  return storage;
}

afterEach(() => {
  dispose();
  root.remove();
});

const $ = (selector, from = root) => from.querySelector(selector);
const buttons = (label, from = root) =>
  [...from.querySelectorAll('button')].filter((b) => b.textContent.trim() === label);
const add = (index) => buttons('Add')[index].click();
const lines = () =>
  [...root.querySelectorAll('.lines li')].map((li) => [
    li.querySelector('span').textContent,
    li.querySelector('input').value,
  ]);
const total = () => $('.total')?.textContent;

function setQuantity(index, value) {
  const input = root.querySelectorAll('.lines input')[index];
  input.value = String(value);
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

test('adds products, counts them and keeps a row when its quantity changes', async () => {
  await start();
  expect($('.hint').textContent).toBe('Your cart is empty.');
  add(0);
  add(0);
  add(1);
  expect(lines()).toEqual([
    ['Green tea', '2'],
    ['Clay mug', '1'],
  ]);
  expect($('h2').textContent).toBe('Cart (3)');
  expect(total()).toBe('Total: $21.00');
  const row = root.querySelector('.lines li');
  setQuantity(0, 5);
  expect(root.querySelector('.lines li')).toBe(row);
  expect(total()).toBe('Total: $34.50');
});

test('a quantity of zero removes the line', async () => {
  await start();
  add(2);
  setQuantity(0, 0);
  expect(lines()).toEqual([]);
});

test('prices follow the chosen currency', async () => {
  await start();
  add(1);
  const select = $('select');
  select.value = 'EUR';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  expect(total()).toMatch(/^Total: 11,04\s€$/);
  expect(root.querySelector('.catalog li span:nth-child(2)').textContent).toMatch(/^4,14\s€$/);
});

test('keeps the cart when the page is opened again', async () => {
  const storage = await start();
  add(3);
  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect(lines()).toEqual([['Wild honey', '1']]);
});

test('logs every change and can go back to an earlier state', async () => {
  await start();
  add(0);
  add(1);
  buttons('History')[0].click();
  const entries = [...root.querySelectorAll('.history code')].map((code) => code.textContent);
  expect(entries).toEqual(['@init()', 'add("tea")', 'add("mug")']);
  buttons('Go back here')[1].click();
  expect(lines()).toEqual([['Green tea', '1']]);
});

test('checks out in a dialog over the page', async () => {
  await start();
  add(0);
  buttons('Check out')[0].click();
  const dialog = document.querySelector('[role=dialog]');
  expect(root.contains(dialog)).toBe(false);
  expect(dialog.textContent).toContain('1 items for $4.50');
  buttons('Cancel', dialog)[0].click();
  expect(document.querySelector('[role=dialog]')).toBeNull();
  buttons('Check out')[0].click();
  buttons('Place order', document.querySelector('[role=dialog]'))[0].click();
  expect(document.querySelector('[role=dialog]')).toBeNull();
  expect($('[role=status]').textContent).toBe('Order placed: 1 items.');
  expect(lines()).toEqual([]);
});
