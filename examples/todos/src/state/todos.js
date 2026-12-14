// The app's state and the only code that changes it. No markup here.
import { createSelector, effect, memo, signal } from '@brishstack/js';
import { produce, store } from '@brishstack/store';
import { loadTodos, saveTodos } from '../lib/storage.js';

const FILTERS = {
  All: () => true,
  Active: (todo) => !todo.done,
  Done: (todo) => todo.done,
};

/** Call it inside a render or a root, which owns the effect that saves. */
export function createTodos(storage) {
  const [state, setState] = store({ todos: loadTodos(storage) });
  const [filter, setFilter] = signal('All');
  effect(() => saveTodos(storage, state.todos));

  return {
    filters: Object.keys(FILTERS),
    isFilter: createSelector(filter),
    setFilter,
    visible: memo(() => state.todos.filter(FILTERS[filter()])),
    left: memo(() => state.todos.filter(FILTERS.Active).length),

    add(text) {
      setState(
        'todos',
        produce((todos) => {
          todos.push({ id: Math.max(0, ...todos.map((todo) => todo.id)) + 1, text, done: false });
        }),
      );
    },
    toggle(id) {
      setState(
        'todos',
        (todo) => todo.id === id,
        'done',
        (done) => !done,
      );
    },
    remove(id) {
      setState('todos', (todos) => todos.filter((todo) => todo.id !== id));
    },
  };
}
