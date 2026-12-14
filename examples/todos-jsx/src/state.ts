// The app's state and the only code that changes it. No markup here.
import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted, type PersistStorage } from '@brishstack/store/persist';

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

// Saved data may be damaged or from an older version of the app.
const isTodo = (todo: unknown) =>
  typeof (todo as Todo | null)?.id === 'number' && typeof (todo as Todo).text === 'string';
const isSaved = (data: unknown) => {
  const { todos } = data as { todos?: unknown };
  return Array.isArray(todos) && todos.every(isTodo);
};

/** Call it inside a render or a root, which owns what it creates. */
export function createTodos(storage: PersistStorage | (() => PersistStorage)) {
  const [filter, setFilter] = signal<Filter>('All');

  const todos = defineStore(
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

  return {
    filters: Object.keys(FILTERS) as Filter[],
    isFilter: createSelector(filter),
    setFilter,
    visible: todos.visible,
    left: todos.left,
    add: todos.add,
    toggle: todos.toggle,
    remove: todos.remove,
  };
}
