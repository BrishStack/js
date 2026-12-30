// @vitest-environment node
import { expect, test } from 'vitest';
import { checkTemplate } from '../src/tooling.js';

/** The texts around the slots, as an editor cuts them out of a file. */
const strings = (parts: TemplateStringsArray, ..._slots: unknown[]) => [...parts];

test('finds nothing wrong in a right template', () => {
  for (const right of [
    strings`<p class="a ${1} b" onClick=${2}>${3}</p>`,
    strings`<input value=${1} /><textarea>${2}</textarea>`,
    strings`${1}`,
    strings`plain`,
    strings`a < b`,
  ])
    expect(checkTemplate(right)).toBeNull();
});

test('says which slot is wrong, and why, in the words of html', () => {
  expect(checkTemplate(strings`<p>${1}</p><div ${2}></div>`)).toEqual({
    slot: 1,
    message: expect.stringMatching(/^a \${…} cannot be in an attribute name/),
  });
  expect(checkTemplate(strings`<${1}></${2}>`)).toMatchObject({
    slot: 0,
    message: expect.stringContaining('a tag name'),
  });
  expect(checkTemplate(strings`<b>${0}</b><!-- ${1} -->${2}`)?.slot).toBe(1);
  const many = ['<p>', ...Array(5000).fill('</p><p>'), '</p><p ', '>'];
  const start = performance.now();
  expect(checkTemplate(many)?.slot).toBe(5001);
  expect(performance.now() - start).toBeLessThan(1000);
  expect(checkTemplate(strings`<style>${1}</style>`)?.message).toContain('<style>');
});
