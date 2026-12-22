import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const saved = vi.hoisted(() => ({ storage: null, blocked: false }));
vi.mock('../src/lib/storage.ts', () => ({
  storage: () => {
    if (saved.blocked) throw new Error('blocked');
    return saved.storage;
  },
}));

function memory(initial) {
  const items = new Map(initial === undefined ? [] : [['notes', initial]]);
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
const noteButtons = () => [...root.querySelectorAll('.note-item')];

test('creates, edits, persists and deletes a note', async () => {
  const storage = await start();
  expect(noteButtons()).toHaveLength(2);
  $('[data-test=new-note]').click();
  expect(noteButtons()).toHaveLength(3);

  const title = $('input[name=title]');
  title.value = 'Meeting notes';
  title.dispatchEvent(new Event('input', { bubbles: true }));

  const body = $('textarea[name=body]');
  body.value = '## Agenda\n- Ship `v1`\n<img src=x onerror=alert(1)>';
  body.dispatchEvent(new Event('input', { bubbles: true }));
  expect($('[data-test=words]').textContent.trim()).toBe('8 words');

  $('[data-test=preview-toggle]').click();
  const preview = $('[data-test=preview]');
  expect(preview.querySelector('h2').textContent).toBe('Agenda');
  expect(preview.querySelector('code').textContent).toBe('v1');
  expect(preview.querySelector('img')).toBeNull();

  dispose();
  root.remove();
  vi.resetModules();
  await start(storage);
  expect(noteButtons().some((b) => b.textContent.includes('Meeting notes'))).toBe(true);

  noteButtons()
    .find((b) => b.textContent.includes('Meeting notes'))
    .click();
  $('[data-test=delete]').click();
  expect(noteButtons()).toHaveLength(2);
});

test('filters notes by search query and tag', async () => {
  await start();
  const search = $('input[name=search]');
  search.value = 'checklist';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  expect(noteButtons()).toHaveLength(1);
  expect(noteButtons()[0].textContent).toContain('Release checklist');

  search.value = '';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  const tagBtn = [...root.querySelectorAll('.tag-chip')].find((b) => b.textContent === '#guide');
  tagBtn.click();
  expect(noteButtons()).toHaveLength(1);
  expect(noteButtons()[0].textContent).toContain('Welcome to Notes');
});
