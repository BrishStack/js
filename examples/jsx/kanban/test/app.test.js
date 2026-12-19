import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const saved = vi.hoisted(() => ({ storage: null, blocked: false }));
vi.mock('../src/lib/storage.ts', () => ({
  storage: () => {
    if (saved.blocked) throw new Error('blocked');
    return saved.storage;
  },
}));

function memory(initial) {
  const items = new Map(initial === undefined ? [] : [['kanban', initial]]);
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
  const { mount } = await import('../src/app.tsx');
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root);
  return storage;
}

afterEach(() => {
  dispose();
  root.remove();
});

const $ = (selector) => root.querySelector(selector);
const cards = () => [...root.querySelectorAll('[data-test=task-card]')];

test('adds a task, moves it across columns, and persists', async () => {
  const storage = await start();
  expect($('[data-test=count-todo]').textContent).toBe('1');
  expect($('[data-test=count-doing]').textContent).toBe('1');
  expect($('[data-test=count-done]').textContent).toBe('1');

  const input = $('input[name=title]');
  input.value = 'Ship docs';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  $('form').requestSubmit();

  expect($('[data-test=count-todo]').textContent).toBe('2');
  expect(cards()).toHaveLength(4);

  const forward = $('button[aria-label="Move Ship docs forward"]');
  forward.click();
  expect($('[data-test=count-todo]').textContent).toBe('1');
  expect($('[data-test=count-doing]').textContent).toBe('2');

  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect($('[data-test=count-doing]').textContent).toBe('2');
});

test('filters tasks by priority and search query', async () => {
  await start();
  const highBtn = [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === 'high');
  highBtn.click();
  expect(cards()).toHaveLength(1);
  expect(cards()[0].textContent).toContain('Design token scale');

  const allBtn = [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === 'all');
  allBtn.click();
  const search = $('input[name=search]');
  search.value = 'vite';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  expect(cards()).toHaveLength(1);
  expect(cards()[0].textContent).toContain('Wire Vite plugin');
});
