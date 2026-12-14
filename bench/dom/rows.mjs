// The page side of the DOM benchmark (see run.mjs): the driver that runs the same data and
// operations on every row app (apps/*.mjs), the scenarios, and the functions run.mjs calls in the
// page. Each app module exports `name`, `lib` ({ signal, write }) and `app(table, state)`.

// prettier-ignore
const ADJECTIVES = [
  'pretty',
  'large',
  'big',
  'small',
  'tall',
  'short',
  'long',
  'handsome',
  'plain',
  'quaint',
  'clean',
  'elegant',
  'easy',
  'angry',
  'crazy',
  'helpful',
  'mushy',
  'odd',
  'unsightly',
  'adorable',
  'important',
  'inexpensive',
  'cheap',
  'expensive',
  'fancy',
];
// prettier-ignore
const COLOURS = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'brown', 'white', 'black', 'orange'];
// prettier-ignore
const NOUNS = [
  'table',
  'chair',
  'house',
  'bbq',
  'desk',
  'car',
  'pony',
  'cookie',
  'sandwich',
  'burger',
  'pizza',
  'mouse',
  'keyboard',
];

/**
 * Mount the app of `module` in a new `<table>` and return its operations. Each operation is
 * complete (DOM included) when it returns: `lib.write` flushes. Labels come from a seeded
 * generator, so every app gets the same rows.
 */
function createDriver({ lib, app }) {
  let seed = 1;
  let nextId = 1;
  const random = (max) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % max;
  };
  const [rows, setRows] = lib.signal([]);
  const [selected, setSelected] = lib.signal(undefined);
  const build = (count) => {
    const data = new Array(count);
    for (let i = 0; i < count; i++) {
      const [label, setLabel] = lib.signal(
        `${ADJECTIVES[random(ADJECTIVES.length)]} ${COLOURS[random(COLOURS.length)]} ${NOUNS[random(NOUNS.length)]}`,
      );
      data[i] = { id: nextId++, label, setLabel };
    }
    return data;
  };
  const select = (id) => lib.write(() => setSelected(id));
  const remove = (id) => {
    const data = rows().slice();
    data.splice(
      data.findIndex((row) => row.id === id),
      1,
    );
    lib.write(() => setRows(data));
  };

  const table = document.createElement('table');
  table.className = 'table table-hover table-striped test-data';
  document.body.append(table);
  app(table, { rows, selected, select, remove });

  return {
    table,
    count: () => rows().length,
    create: (count) => lib.write(() => setRows(build(count))),
    update: () => {
      const data = rows();
      lib.write(() => {
        for (let i = 0; i < data.length; i += 10) data[i].setLabel(`${data[i].label()} !!!`);
      });
    },
    select: (index) => select(rows()[index].id),
    swap: () => {
      const data = rows().slice();
      const row = data[1];
      data[1] = data[998];
      data[998] = row;
      lib.write(() => setRows(data));
    },
    remove: (index) => remove(rows()[index].id),
    clear: () => lib.write(() => setRows([])),
  };
}

function rowCount(driver) {
  return driver.table.querySelectorAll('tr').length;
}

function expect(condition, message) {
  if (!condition) throw new Error(`benchmark self-check failed: ${message}`);
}

/** A table of 1,000 rows, as most scenarios start from. */
function thousand(driver) {
  if (driver.count() !== 1000) {
    driver.clear();
    driver.create(1000);
  }
}

/**
 * Each scenario: `setup` (not timed) brings the table to its start state; `run` (timed) is the
 * operation; `check` (not timed) asserts its result.
 */
export const scenarios = {
  create1k: {
    name: 'create 1,000 rows',
    setup: (d) => d.clear(),
    run: (d) => d.create(1000),
    check: (d) => expect(rowCount(d) === 1000, 'create1k'),
  },
  create10k: {
    name: 'create 10,000 rows',
    setup: (d) => d.clear(),
    run: (d) => d.create(10000),
    check: (d) => expect(rowCount(d) === 10000, 'create10k'),
  },
  update: {
    name: 'update every 10th of 1,000',
    setup: thousand,
    run: (d) => d.update(),
    check: (d) => expect(d.table.querySelector('tr:nth-child(11) a').textContent.endsWith(' !!!'), 'update'),
  },
  select: {
    name: 'select one of 1,000',
    setup: thousand,
    // A different row each time: the previous one loses the class, the new one gets it.
    run: (d, k) => d.select(k % 1000),
    check: (d, k) =>
      expect(
        d.table.querySelectorAll('tr.danger').length === 1 &&
          d.table.querySelectorAll('tr')[k % 1000].className === 'danger',
        'select',
      ),
  },
  swap: {
    name: 'swap two of 1,000',
    setup: thousand,
    run: (d) => d.swap(),
    check: (d) => expect(rowCount(d) === 1000, 'swap'),
  },
  remove: {
    name: 'remove one of 1,000',
    setup: (d) => {
      d.clear();
      d.create(1000);
    },
    run: (d) => d.remove(3),
    check: (d) => expect(rowCount(d) === 999, 'remove'),
  },
  clear: {
    name: 'clear 1,000',
    setup: thousand,
    run: (d) => d.clear(),
    check: (d) => expect(rowCount(d) === 0, 'clear'),
  },
};

// Layout is forced before each timed operation and, unless measure() is told not to, at its end:
// the same for every app.
function layout() {
  return document.body.offsetHeight;
}

// A macrotask: whatever an app queued (a microtask, a timer) runs before the next step.
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Install `window.bench` for the app `module`. */
export function start(module) {
  let driver;
  const get = () => (driver ??= createDriver(module));
  window.bench = {
    name: module.name,
    /** Timings in ms of `samples` runs of the scenario `id`, after `warmup` runs that are not kept. */
    async measure(id, warmup, samples, forceLayout = true) {
      const scenario = scenarios[id];
      const d = get();
      const gc = window.gc ?? (() => {});
      const times = [];
      for (let k = 0; k < warmup + samples; k++) {
        scenario.setup(d, k);
        layout();
        await tick();
        gc();
        const start = performance.now();
        scenario.run(d, k);
        if (forceLayout) layout();
        const time = performance.now() - start;
        scenario.check(d, k);
        if (k >= warmup) times.push(time);
        await tick();
      }
      return times;
    },
    /**
     * The table's markup after each step of a fixed sequence, read as soon as the step returns, and
     * whether it was still the same after a macrotask (nothing left for later).
     */
    async verify() {
      const d = get();
      const snapshots = [];
      const step = async (label, fn) => {
        fn();
        const now = d.table.innerHTML;
        await tick();
        snapshots.push({ label, html: now, settled: d.table.innerHTML === now });
      };
      const link = (row, n) => d.table.querySelectorAll('tr')[row].querySelectorAll('a')[n];
      await step('create 1,000', () => d.create(1000));
      await step('update every 10th', () => d.update());
      await step('select row 1', () => d.select(1));
      await step('select row 2', () => d.select(2));
      await step('swap rows 1 and 998', () => d.swap());
      await step('remove row 3', () => d.remove(3));
      await step('click the label of row 4', () => link(4, 0).click());
      await step('click the remove link of row 0', () => link(0, 1).click());
      await step('clear', () => d.clear());
      await step('create 10,000', () => d.create(10000));
      await step('create 1,000 (replace 10,000)', () => d.create(1000));
      await step('clear again', () => d.clear());
      return { crossOriginIsolated: window.crossOriginIsolated, snapshots };
    },
  };
}
