import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('BENCHMARKS.md has the numbers of the newest comparison of the libraries', async () => {
  const report = '../bench/libraries/report.mjs';
  const { newest, tables } = await import(/* @vite-ignore */ report);
  const page = readFileSync(new URL('../BENCHMARKS.md', import.meta.url), 'utf8');
  const result = newest();
  const { apps, updates } = tables(result);
  expect(page).toContain(apps);
  expect(page).toContain(updates);
  for (const { versions } of Object.values<{ versions: Record<string, string> }>(result.summary))
    for (const [name, version] of Object.entries(versions))
      if (!name.startsWith('@brishstack/')) expect(page).toContain(`${name} ${version}`);
});
