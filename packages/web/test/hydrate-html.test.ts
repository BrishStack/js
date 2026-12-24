import { Show } from '@brishstack/js';
import { afterEach, expect, test } from 'vitest';
import { hydrate } from '../src/hydrate.js';
import { html } from '../src/html/index.js';
import { renderToString } from '../src/server/index.js';

const host = document.body.appendChild(document.createElement('div'));
let dispose: (() => void) | undefined;
afterEach(() => dispose?.());

/** Draws `code` as a server does, and takes it over. */
function takeOver(code: () => ReturnType<typeof html>, options?: { hydrate: boolean }) {
  host.innerHTML = renderToString(code as never, options);
  const before = [...host.querySelectorAll('input')];
  for (const input of before) input.value = `typed in ${input.name}`;
  dispose = hydrate(code as never, host);
  const after = [...host.querySelectorAll('input')];
  return { after, kept: after.map((input) => before.includes(input)) };
}

test('html templates are taken over in the order they are made: values first, then what is live', () => {
  const { after, kept } = takeOver(
    () =>
      html`<main>${[
        Show({ when: true, children: () => html`<input name="live">` }),
        html`<input name="value">`,
        html`<label><input name="inner"></label>`,
      ]}</main>`,
    { hydrate: true },
  );
  expect(after.map(({ name, value }) => [name, value])).toEqual([
    ['live', 'typed in live'],
    ['value', 'typed in value'],
    ['inner', 'typed in inner'],
  ]);
  expect(kept).toEqual([true, true, true]);
});

test('a template with several roots does not shift those after it', () => {
  const { after, kept } = takeOver(
    () =>
      html`<main>${[html`<b>one</b><i>two</i>`, html`text`, html`<input name="a">`, html`<input name="b">`]}</main>`,
    { hydrate: true },
  );
  expect(kept).toEqual([true, true]);
  expect(after.map((input) => input.value)).toEqual(['typed in a', 'typed in b']);
});
