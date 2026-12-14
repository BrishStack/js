import { createRoot } from '@brishstack/signals';
import { expect, test, vi } from 'vitest';
import { persist, type PersistStorage } from '../src/persist.js';
import { store } from '../src/index.js';

function memory(initial?: string) {
  let value = initial ?? null;
  const writes: string[] = [];
  const storage: PersistStorage = {
    getItem: () => value,
    setItem: (_, next) => {
      writes.push(next);
      value = next;
    },
    removeItem: () => {
      value = null;
    },
  };
  return { storage, writes, value: () => value };
}

const saved = (data: unknown, v = 0) => JSON.stringify({ v, data });
const initial = () => ({ todos: [] as string[], filter: 'all' });

test('restores saved state before returning, and writes nothing just by loading', () => {
  const { storage, writes } = memory(saved({ todos: ['a'], filter: 'done' }));
  const [state, setState] = store(initial());
  persist(state, setState, { key: 'k', storage });
  expect(state.todos).toEqual(['a']);
  expect(state.filter).toBe('done');
  expect(writes).toEqual([]);
});

test('saves after each change', () => {
  const { storage, writes } = memory();
  const [state, setState] = store(initial());
  persist(state, setState, { key: 'k', storage });
  setState('todos', (todos) => [...todos, 'a']);
  setState('filter', 'done');
  expect(writes).toEqual([saved({ todos: ['a'], filter: 'all' }), saved({ todos: ['a'], filter: 'done' })]);
});

test('keeps the initial value of a field that the saved data does not have', () => {
  const [state, setState] = store(initial());
  persist(state, setState, { key: 'k', storage: memory(saved({ todos: ['a'] })).storage });
  expect(state.filter).toBe('all');
});

test.each([
  ['damaged text', '{not json'],
  ['another shape', JSON.stringify([1, 2])],
  ['data that is not an object', saved(5)],
  ['data the validator refuses', saved({ todos: 'no' })],
])('keeps the initial state for %s, reports it and leaves the saved text', (_, text) => {
  const { storage, value } = memory(text);
  const onError = vi.fn();
  const [state, setState] = store(initial());
  const validate = (data: unknown) => Array.isArray((data as { todos?: unknown }).todos);
  persist(state, setState, { key: 'k', storage, validate, onError });
  expect(state.todos).toEqual([]);
  expect(onError).toHaveBeenCalledWith(expect.anything(), 'load');
  expect(value()).toBe(text);
});

test('migrates data saved by another version', () => {
  const [state, setState] = store(initial());
  const migrate = vi.fn((data: unknown) => ({ todos: (data as { items: string[] }).items }));
  persist(state, setState, { key: 'k', storage: memory(saved({ items: ['a'] }, 1)).storage, version: 2, migrate });
  expect(migrate).toHaveBeenCalledWith({ items: ['a'] }, 1);
  expect(state.todos).toEqual(['a']);
});

test('ignores another version when there is no migration', () => {
  const onError = vi.fn();
  const [state, setState] = store(initial());
  persist(state, setState, { key: 'k', storage: memory(saved({ todos: ['a'] }, 1)).storage, version: 2, onError });
  expect(state.todos).toEqual([]);
  expect(onError).toHaveBeenCalledWith(expect.anything(), 'load');
});

test('keeps the app working when the storage cannot be reached', () => {
  const onError = vi.fn();
  const [state, setState] = store(initial());
  const blocked = () => {
    throw new Error('blocked');
  };
  persist(state, setState, { key: 'k', storage: blocked, onError });
  setState('filter', 'done');
  expect(state.filter).toBe('done');
  expect(onError).toHaveBeenCalledWith(expect.anything(), 'load');
  expect(onError).toHaveBeenCalledWith(expect.anything(), 'save');
});

test('keeps the app working when a write fails, and saves on the next change', () => {
  const { storage, value } = memory();
  let full = true;
  const onError = vi.fn();
  const [state, setState] = store(initial());
  persist(state, setState, {
    key: 'k',
    storage: {
      ...storage,
      setItem: (key, text) => {
        if (full) throw new Error('quota');
        storage.setItem(key, text);
      },
    },
    onError,
  });
  setState('filter', 'done');
  expect(onError).toHaveBeenCalledWith(expect.anything(), 'save');
  full = false;
  setState('todos', ['a']);
  expect(value()).toBe(saved({ todos: ['a'], filter: 'done' }));
});

test('saves a change made in the same root, before the root returns', () => {
  const { storage, value } = memory();
  createRoot(() => {
    const [state, setState] = store(initial());
    persist(state, setState, { key: 'k', storage });
    setState('filter', 'done');
  });
  expect(value()).toBe(saved({ todos: [], filter: 'done' }));
});

test('stops saving on stop, and when its owner is disposed; clear removes what was saved', () => {
  const { storage, writes, value } = memory();
  const [state, setState] = store(initial());
  const first = persist(state, setState, { key: 'k', storage });
  setState('filter', 'done');
  first.clear();
  expect(value()).toBeNull();
  first.stop();
  setState('filter', 'all');
  const dispose = createRoot((dispose) => {
    persist(state, setState, { key: 'k', storage });
    return dispose;
  });
  dispose();
  setState('filter', 'active');
  expect(writes).toHaveLength(1);
});
