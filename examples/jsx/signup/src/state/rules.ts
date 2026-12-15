// What is wrong with the form now.
import { memo } from '@brishstack/js';
import { type Name, touched, values } from './form.js';
import { availability, NAME } from './name.js';

/** How strong a password looks, from 0 to 4. */
export function strength(password: string): number {
  if (!password) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter((kind) => kind.test(password)).length;
  return Math.min(4, Math.max(1, kinds - (password.length < 10 ? 1 : 0)));
}

export const errors = memo(() => {
  const found: Partial<Record<Name, string>> = {};
  if (!NAME.test(values.username)) found.username = 'Use 3 to 20 letters, digits or _.';
  else if (availability() === 'taken') found.username = 'This name is taken.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) found.email = 'Enter an email address.';
  if (values.password.length < 8) found.password = 'Use at least 8 characters.';
  else if (strength(values.password) < 2) found.password = 'Mix in capitals, digits or symbols.';
  if (values.confirm !== values.password) found.confirm = 'The passwords differ.';
  if (!values.country) found.country = 'Choose a country.';
  if (!values.terms) found.terms = 'Accept the terms to go on.';
  return found;
});

/** An error is shown once its field has been left, or the form was sent. */
export const shown = (name: Name): string | undefined => (touched[name] ? errors()[name] : undefined);
