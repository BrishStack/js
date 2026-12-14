import { createRoot, effect } from '@brishstack/signals';
import { expect, expectTypeOf, test } from 'vitest';
import { defineStore } from '../src/define.js';

interface Todo {
  id: number;
  text: string;
  done: boolean;
}

const create = () =>
  defineStore(
    { todos: [] as Todo[], added: 0 },
    (set, state) => ({
      add(text: string) {
        const id = state.todos.length + 1;
        set('todos', (todos) => [...todos, { id, text, done: false }]);
        set('added', (n) => n + 1);
        return id;
      },
      toggle(id: number) {
        set(
          'todos',
          (todo) => todo.id === id,
          'done',
          (done) => !done,
        );
      },
    }),
    { derived: (state) => ({ left: () => state.todos.filter((todo) => !todo.done).length }) },
  );

test('actions change the state and derived values follow', () => {
  const todos = create();
  expect(todos.add('a')).toBe(1);
  todos.add('b');
  todos.toggle(1);
  expect(todos.state.todos.map((todo) => todo.done)).toEqual([true, false]);
  expect(todos.left()).toBe(1);
  expectTypeOf(todos.left).toEqualTypeOf<() => number>();
  expectTypeOf(todos.add).toEqualTypeOf<(text: string) => number>();
});

test('the state can only be changed through actions', () => {
  const todos = create();
  expect(() => {
    todos.state.added = 5;
  }).toThrow(/read-only/);
  expect(Object.keys(todos).sort()).toEqual(['add', 'left', 'reset', 'state', 'toggle']);
});

test('one action notifies once, however many writes it makes', () => {
  const todos = create();
  let runs = 0;
  effect(() => {
    todos.state.todos.length;
    todos.state.added;
    runs++;
  });
  todos.add('a');
  expect(runs).toBe(2);
});

test('calling an action inside an effect does not subscribe the effect to what the action reads', () => {
  const todos = create();
  let runs = 0;
  effect(() => {
    runs++;
    todos.add('once');
  });
  todos.add('again');
  expect(runs).toBe(1);
});

test('leaves the object it was given unchanged', () => {
  const initial = { list: [1] };
  const numbers = defineStore(initial, (set) => ({ push: () => set('list', (list) => [...list, 2]) }));
  numbers.push();
  expect(initial).toEqual({ list: [1] });
});

test.each(['state', 'left'])('refuses an action named %s, which is taken', (name) => {
  expect(() => defineStore({ a: 1 }, () => ({ [name]: () => 1 }), { derived: () => ({ left: () => 1 }) })).toThrow(
    TypeError,
  );
});

test('derived values are disposed with the owner the store was defined in', () => {
  let runs = 0;
  const made = createRoot((dispose) => {
    const counter = defineStore({ n: 1 }, (set) => ({ up: () => set('n', (n) => n + 1) }), {
      derived: (state) => ({
        double: () => {
          runs++;
          return state.n * 2;
        },
      }),
    });
    expect(counter.double()).toBe(2);
    return { counter, dispose };
  });
  made.dispose();
  made.counter.up();
  made.counter.double();
  expect(runs).toBe(1);
});

test('reset returns to the initial state, removing what was added', () => {
  const form = defineStore({ user: { name: '' } as { name: string; nick?: string }, tags: ['a'] }, (set) => ({
    edit() {
      set('user', 'name', 'Ada');
      set('user', 'nick', 'al');
      set('tags', (tags) => [...tags, 'b']);
    },
  }));
  let runs = 0;
  effect(() => {
    form.state.user.name;
    form.state.tags.length;
    runs++;
  });
  form.edit();
  form.reset();
  expect(form.state).toEqual({ user: { name: '' }, tags: ['a'] });
  expect(runs).toBe(3);
  // The reset state shares nothing with the initial one: changing it does not change what reset restores.
  form.edit();
  form.reset();
  expect(form.state).toEqual({ user: { name: '' }, tags: ['a'] });
});

test('reset keeps values the store does not look into', () => {
  const when = new Date(0);
  const clock = defineStore({ when, list: [when] }, (set) => ({ move: () => set('when', new Date(1)) }));
  clock.move();
  clock.reset();
  expect(clock.state.when).toBe(when);
  expect(clock.state.list[0]).toBe(when);
});

test('refuses an action named reset, which is taken', () => {
  // @ts-expect-error the types refuse it too
  expect(() => defineStore({}, () => ({ reset: () => 1 }))).toThrow(TypeError);
});
