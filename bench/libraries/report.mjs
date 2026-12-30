// The tables of `BENCHMARKS.md` and of the docs, from a file in `results`. Alone, it prints them for the newest one.
import { readdirSync, readFileSync } from 'node:fs';

export const names = {
  brishstack: 'BrishStack',
  angular: 'Angular',
  preact: 'Preact',
  react: 'React',
  solid: 'Solid',
  svelte: 'Svelte',
  vue: 'Vue',
  'by-hand': 'By hand',
};
export const work = {
  create: 'Create 1,000 rows',
  create10k: 'Create 10,000 rows',
  replace: 'Replace all 1,000',
  append: 'Add 1,000 to 1,000',
  update: 'Change every 10th of 1,000',
  select: 'Select one of 1,000',
  swap: 'Swap two of 1,000',
  remove: 'Remove one of 1,000',
  clear: 'Clear 1,000',
};
const libraries = Object.keys(names);

export function newest() {
  const folder = new URL('results/', import.meta.url);
  const file = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .at(-1);
  return JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
}

const digits = (value) => value.toFixed(value < 10 ? 2 : 1);

/** The two tables, as Markdown. */
export function tables({ summary }) {
  const table = (head, rows) =>
    [head, ['---', ...head.slice(1).map(() => '---:')], ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
  return {
    apps: table(
      ['', 'Counter, kB', 'Table, kB', 'Start, ms', 'Memory with 10,000 rows, MB', 'After clearing, MB'],
      libraries.map((name) => {
        const { size, start, memory } = summary[name];
        const all = [size.counter.gzip, size.table.gzip, start, memory.filled];
        return [names[name], ...all.map((value) => value.toFixed(1)), memory.cleared.toFixed(2)];
      }),
    ),
    updates: table(
      ['ms', ...libraries.map((name) => names[name])],
      Object.entries(work).map(([step, name]) => [
        name,
        ...libraries.map((library) => digits(summary[library].steps[step])),
      ]),
    ),
  };
}

if (import.meta.main) {
  const result = newest();
  const { apps, updates } = tables(result);
  console.log(`${result.date}\n\n${apps}\n\n${updates}\n`);
}
