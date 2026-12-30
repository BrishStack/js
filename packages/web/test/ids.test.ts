import { createUniqueId } from '@brishstack/signals';
import { expect, test } from 'vitest';
import { render } from '../src/index.js';

test('each render on a page has ids of its own, and the first keeps those of the server', () => {
  const id = () => {
    let made = '';
    const dispose = render(() => {
      made = createUniqueId();
      return null;
    }, document.createElement('div'));
    return { made, dispose };
  };
  const [one, two, three] = [id(), id(), id()];
  expect(one.made).toBe('bs-0');
  expect(new Set([one.made, two.made, three.made]).size).toBe(3);
  // A place that is free is used again, and only once, also when dispose is called twice.
  two.dispose();
  const four = id();
  expect(four.made).toBe(two.made);
  two.dispose();
  const five = id();
  expect([one.made, three.made, four.made]).not.toContain(five.made);
  for (const { dispose } of [one, three, four, five]) dispose();
  const again = id();
  expect(again.made).toBe('bs-0');
  again.dispose();
});
