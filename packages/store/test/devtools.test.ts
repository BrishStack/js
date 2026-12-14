import { effect } from '@brishstack/signals';
import { expect, test } from 'vitest';
import { defineStore } from '../src/define.js';
import { devtools } from '../src/devtools.js';
import { persisted } from '../src/persist.js';

const create = (tools = devtools()) => ({
  tools,
  list: defineStore(
    { items: [] as string[] },
    (set) => ({
      add: (item: string) => set('items', (items) => [...items, item]),
      async load(item: string) {
        await Promise.resolve();
        set('items', (items) => [...items, item]);
      },
      fail() {
        set('items', ['broken']);
        throw new Error('no');
      },
    }),
    { middleware: [tools] },
  ),
});

const log = (tools: ReturnType<typeof devtools>) =>
  tools.history().map(({ name, args, state }) => [name, args, (state as { items: string[] }).items]);

test('logs the initial state and then every action with the state after it', () => {
  const { tools, list } = create();
  list.add('a');
  list.add('b');
  list.reset();
  expect(log(tools)).toEqual([
    ['@init', [], []],
    ['add', ['a'], ['a']],
    ['add', ['b'], ['a', 'b']],
    ['reset', [], []],
  ]);
});

test('jumps to the state of any entry, without adding one', () => {
  const { tools, list } = create();
  list.add('a');
  list.add('b');
  tools.jump(1);
  expect(list.state.items).toEqual(['a']);
  tools.jump(0);
  expect(list.state.items).toEqual([]);
  tools.jump(2);
  expect(list.state.items).toEqual(['a', 'b']);
  expect(tools.history()).toHaveLength(3);
  // The entry is a copy: changing the store after a jump does not rewrite history.
  tools.jump(1);
  list.add('c');
  expect(log(tools)[1]?.[2]).toEqual(['a']);
});

test('the history is reactive', () => {
  const { tools, list } = create();
  const lengths: number[] = [];
  effect(() => lengths.push(tools.history().length));
  list.add('a');
  expect(lengths).toEqual([1, 2]);
});

test('logs an asynchronous action again when it settles', async () => {
  const { tools, list } = create();
  await list.load('late');
  await Promise.resolve();
  expect(log(tools).slice(1)).toEqual([
    ['load', ['late'], []],
    ['load', ['late'], ['late']],
  ]);
});

test('logs what an action changed before it threw', () => {
  const { tools, list } = create();
  expect(() => list.fail()).toThrow('no');
  expect(log(tools)[1]).toEqual(['fail', [], ['broken']]);
});

test('keeps only the newest entries', () => {
  const { tools, list } = create(devtools({ limit: 2 }));
  list.add('a');
  list.add('b');
  expect(tools.history().map((entry) => entry.args[0])).toEqual(['a', 'b']);
});

test('refuses a jump to an entry that is not there, and a second store', () => {
  const { tools } = create();
  expect(() => tools.jump(5)).toThrow(RangeError);
  expect(() => create(tools)).toThrow(/one store/);
});

test('the first entry holds the restored state, whichever order devtools and persisted are listed in', () => {
  const storage = { getItem: () => JSON.stringify({ v: 0, data: { n: 7 } }), setItem: () => {} };
  for (const restoreLast of [true, false]) {
    const tools = devtools();
    const restore = persisted({ key: 'k', storage });
    defineStore({ n: 0 }, () => ({}), { middleware: restoreLast ? [tools, restore] : [restore, tools] });
    expect(tools.history()[0]?.state).toEqual({ n: 7 });
  }
});

test('refuses a limit that keeps nothing', () => {
  expect(() => devtools({ limit: 0 })).toThrow(RangeError);
});
