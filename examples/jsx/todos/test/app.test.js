import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The app reads its storage from this module: here it reads what each test gives it.
const saved = vi.hoisted(() => ({ storage: null, blocked: false }));
vi.mock('../src/lib/storage.ts', () => ({
  storage: () => {
    if (saved.blocked) throw new Error('blocked');
    return saved.storage;
  },
}));

/** A `localStorage` stand-in, so each test starts from its own data. */
function memory(initial) {
  const items = new Map(initial === undefined ? [] : [['todos', initial]]);
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
}

let dispose;
let root;

beforeEach(() => {
  // The state lives in modules: each test loads them anew.
  vi.resetModules();
  saved.blocked = false;
});

/** Open the app, as a fresh page load would, on `storage`. */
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
const rows = () => [...root.querySelectorAll('li')];
const texts = () => rows().map((row) => row.querySelector('label span').textContent);
const count = () => $('[data-test=left]').textContent;

function add(text) {
  const input = $('input[name=text]');
  input.value = text;
  $('form').requestSubmit();
}

const click = (label) => [...root.querySelectorAll('button')].find((b) => b.textContent === label).click();

test('adds a todo, clears the field and counts what is left', async () => {
  await start();
  expect($('[data-test=empty]')).not.toBeNull();
  add('Buy milk');
  add('Write docs');
  expect(texts()).toEqual(['Buy milk', 'Write docs']);
  expect($('input[name=text]').value).toBe('');
  expect(count()).toBe('2 left');
  expect($('[data-test=empty]')).toBeNull();
});

test('ignores a blank todo', async () => {
  await start();
  add('   ');
  expect(rows()).toHaveLength(0);
});

test('shows what the user typed as text, never as markup', async () => {
  await start();
  add('<img src=x onerror=alert(1)>');
  expect(texts()).toEqual(['<img src=x onerror=alert(1)>']);
  expect($('img')).toBeNull();
});

test('toggles and removes a todo without rebuilding the other rows', async () => {
  await start();
  add('a');
  add('b');
  const [first, second] = rows();
  second.querySelector('input').click();
  expect(second.className).toBe('done');
  expect(second.querySelector('input').checked).toBe(true);
  expect(count()).toBe('1 left');
  expect(rows()[0]).toBe(first);
  expect(rows()[1]).toBe(second);
  first.querySelector('button').click();
  expect(texts()).toEqual(['b']);
  expect(rows()[0]).toBe(second);
  expect(count()).toBe('0 left');
});

test('filters by all, active and done', async () => {
  await start();
  add('a');
  add('b');
  rows()[0].querySelector('input').click();
  click('Active');
  expect(texts()).toEqual(['b']);
  click('Done');
  expect(texts()).toEqual(['a']);
  rows()[0].querySelector('input').click();
  expect(texts()).toEqual([]);
  click('All');
  expect(texts()).toEqual(['a', 'b']);
});

test('saves every change and restores it', async () => {
  const storage = await start();
  add('a');
  rows()[0].querySelector('input').click();
  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect(texts()).toEqual(['a']);
  expect(rows()[0].className).toBe('done');
  expect(rows()[0].querySelector('input').checked).toBe(true);
  add('b');
  expect(JSON.parse(storage.getItem('todos')).data.todos).toEqual([
    { id: 1, text: 'a', done: true },
    { id: 2, text: 'b', done: false },
  ]);
});

test('starts empty when the saved data is damaged', async () => {
  await start(memory('{not json'));
  expect(rows()).toHaveLength(0);
  add('a');
  expect(texts()).toEqual(['a']);
});

test('starts empty when the saved data is not a list of todos', async () => {
  await start(memory(JSON.stringify({ v: 0, data: { todos: [null, 5] } })));
  expect(rows()).toHaveLength(0);
});

test('works without saving when the browser blocks storage', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  saved.blocked = true;
  await start();
  add('a');
  expect(texts()).toEqual(['a']);
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});
