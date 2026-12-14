// The app's state and the only code that changes it. No markup here.
import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';

const FILTERS = {
  All: () => true,
  Active: (todo) => !todo.done,
  Done: (todo) => todo.done,
};

// Saved data may be damaged or from an older version of the app.
const isTodo = (todo) => typeof todo?.id === 'number' && typeof todo.text === 'string';
const isSaved = (data) => Array.isArray(data.todos) && data.todos.every(isTodo);

/** Call it inside a render or a root, which owns what it creates. */
export function createTodos(storage) {
  const [filter, setFilter] = signal('All');

  const todos = defineStore(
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

  return {
    filters: Object.keys(FILTERS),
    isFilter: createSelector(filter),
    setFilter,
    visible: todos.visible,
    left: todos.left,
    add: todos.add,
    toggle: todos.toggle,
    remove: todos.remove,
  };
}
