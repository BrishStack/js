// What runs in the page beside an app: the steps, and what is measured of each.
const tick = () => new Promise((done) => setTimeout(done));
const layout = () => document.body.offsetHeight;
const rows = () => document.querySelectorAll('tr');
const chosen = () => [...document.querySelectorAll('tr.chosen')].map((row) => [...rows()].indexOf(row)).join();
const full = async (app) => {
  await app.clear();
  await app.create(1000);
};

/** `ready` is not timed, `run` is, and `isDone` looks at the page afterwards. `k` counts the samples. */
export const steps = {
  create: { ready: (app) => app.clear(), run: (app) => app.create(1000), isDone: () => rows().length === 1000 },
  create10k: { ready: (app) => app.clear(), run: (app) => app.create(10_000), isDone: () => rows().length === 10_000 },
  replace: { ready: full, run: (app) => app.create(1000), isDone: () => rows().length === 1000 },
  append: { ready: full, run: (app) => app.append(1000), isDone: () => rows().length === 2000 },
  update: {
    ready: full,
    run: (app) => app.update(),
    isDone: () => document.querySelectorAll('tr:nth-child(10n + 1) td:nth-child(2)')[99].textContent.endsWith('!!!'),
  },
  select: {
    ready: async (app, k) => {
      if (rows().length !== 1000) await full(app);
      await app.select(k + 1);
    },
    run: (app, k) => app.select(k),
    isDone: (k) => chosen() === `${k}`,
  },
  swap: {
    ready: async (app) => {
      await full(app);
      window.second = rows()[1];
    },
    run: (app) => app.swap(),
    isDone: () => rows()[998] === window.second,
  },
  remove: { ready: full, run: (app) => app.remove(3), isDone: () => rows().length === 999 },
  clear: { ready: full, run: (app) => app.clear(), isDone: () => rows().length === 0 },
};

/** Times in ms of `samples` runs, after `warmup` runs that do not count. */
export async function measure(name, warmup, samples) {
  const { ready, run, isDone } = steps[name];
  const times = [];
  for (let k = 0; k < warmup + samples; k++) {
    await ready(window.app, k);
    layout();
    await tick();
    window.gc();
    const start = performance.now();
    await run(window.app, k);
    layout();
    const time = performance.now() - start;
    if (!isDone(k)) throw new Error(`"${name}" did not do its work`);
    if (k >= warmup) times.push(time);
    await tick();
  }
  return times;
}

/** From the text of a script to an app that is drawn, in ms. */
export async function start(url) {
  const code = await (await fetch(url)).text();
  const module = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  const place = document.getElementById('app');
  const drawn = new Promise((done) => {
    new MutationObserver((_, watch) => {
      if (!place.querySelector('button')) return;
      watch.disconnect();
      done();
    }).observe(place, { childList: true, subtree: true });
  });
  await tick();
  window.gc();
  const start = performance.now();
  await Promise.all([import(module), drawn]);
  layout();
  return performance.now() - start;
}

/** What a person has after each step of a fixed run, without the marks that a library leaves for itself. */
export async function outcome() {
  const seen = [];
  const read = () =>
    [...rows()]
      .map(
        (row) =>
          `${row.className}|${[...row.cells].map((cell) => cell.innerHTML.replace(/<!--.*?-->/g, '')).join('|')}`,
      )
      .join('\n');
  const step = async (name, work) => {
    await work();
    const now = read();
    await tick();
    seen.push({ name, text: now, isSettled: read() === now });
  };
  const click = (row, cell) => {
    rows()[row].cells[cell].querySelector('button').click();
    return tick();
  };
  const { app } = window;
  await step('create 1,000', () => app.create(1000));
  await step('update every 10th', () => app.update());
  await step('select row 1', () => app.select(1));
  await step('select row 2', () => app.select(2));
  await step('swap two', () => app.swap());
  await step('remove row 3', () => app.remove(3));
  await step('click the words of row 4', () => click(4, 1));
  await step('click Remove in row 0', () => click(0, 2));
  await step('append 1,000', () => app.append(1000));
  await step('replace all', () => app.create(1000));
  await step('clear', () => app.clear());
  return seen;
}
