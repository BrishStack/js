// The app's state and the only code that changes it. Components import what they need from here.
import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

export interface Todo {
  id: number;
  text: string;
  done: boolean;
}

const FILTERS = {
  All: () => true,
  Active: (todo: Todo) => !todo.done,
  Done: (todo: Todo) => todo.done,
};
export type Filter = keyof typeof FILTERS;
export const filters = Object.keys(FILTERS) as Filter[];

export const [filter, setFilter] = signal<Filter>('All');
export const isFilter = createSelector(filter);

// Saved data may be damaged or from an older version of the app.
const isTodo = (todo: unknown) =>
  typeof (todo as Todo | null)?.id === 'number' && typeof (todo as Todo).text === 'string';
const isSaved = (data: unknown) => {
  const { todos } = data as { todos?: unknown };
  return Array.isArray(todos) && todos.every(isTodo);
};

export const todos = defineStore(
  { todos: [] as Todo[] },
  (set, state) => ({
    add(text: string) {
      const id = Math.max(0, ...state.todos.map((todo) => todo.id)) + 1;
      set('todos', (list) => [...list, { id, text, done: false }]);
    },
    toggle(id: number) {
      set(
        'todos',
        (todo) => todo.id === id,
        'done',
        (done) => !done,
      );
    },
    remove(id: number) {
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
