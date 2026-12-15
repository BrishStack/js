// The app's state and the only code that changes it. Components import what they need from here.
import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

const FILTERS = {
  All: () => true,
  Active: (todo) => !todo.done,
  Done: (todo) => todo.done,
};
export const filters = Object.keys(FILTERS);

export const [filter, setFilter] = signal('All');
export const isFilter = createSelector(filter);

// Saved data may be damaged or from an older version of the app.
const isTodo = (todo) => typeof todo?.id === 'number' && typeof todo.text === 'string';
const isSaved = (data) => Array.isArray(data.todos) && data.todos.every(isTodo);

export const todos = defineStore(
  { todos: [] },
  (set, state) => ({
    add(text) {
      const id = Math.max(0, ...state.todos.map((todo) => todo.id)) + 1;
      set('todos', (list) => [...list, { id, text, done: false }]);
    },
    toggle(id) {
      set(
        'todos',
        (todo) => todo.id === id,
        'done',
        (done) => !done,
      );
    },
    remove(id) {
      set('todos', (list) => list.filter((todo) => todo.id !== id));
    },
  }),
  {
    derived: (state) => ({
      visible: () => state.todos.filter(FILTERS[filter()]),
      left: () => state.todos.filter(FILTERS.Active).length,
    }),
    middleware: [persisted({ key: 'todos', storage, validate: isSaved })],
  },
);
