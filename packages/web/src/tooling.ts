import { markup } from './html/parse.js';

export interface TemplateMistake {
  /** Which `${…}` of the template it is, the first being 0. */
  slot: number;
  message: string;
}

/**
 * For editors: the first `${…}` that `html` would refuse, from the text around the slots, or null. It reads the text
 * as `html` does, and needs no page. A slot in a `<template>` inside the template is not seen: `html` refuses that only
 * when the page runs.
 */
export function checkTemplate(strings: readonly string[]): TemplateMistake | null {
  const fails = (count: number): string | null => {
    const part = strings.slice(0, count);
    try {
      markup(Object.freeze(Object.assign(part, { raw: part })), [], 'bs');
      return null;
    } catch (error) {
      return (error as Error).message;
    }
  };
  let message = fails(strings.length);
  if (message === null) return null;
  // The reader stops at the first one that is wrong, but does not say which it is: halve until it is found.
  let right = 1;
  let wrong = strings.length;
  while (wrong - right > 1) {
    const half = (right + wrong) >> 1;
    const found = fails(half);
    if (found === null) right = half;
    else [wrong, message] = [half, found];
  }
  return { slot: wrong - 2, message: message.replace(/^@brishstack\/js: html: /, '') };
}
