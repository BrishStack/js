// The form's values and its rules. No markup here.
import { type Accessor, batch, memo } from '@brishstack/js';
import { reconcile, store } from '@brishstack/store';
import type { Account } from '../api.js';

export type Values = Account & { confirm: string };
export type Name = keyof Values;
export type Availability = 'checking' | 'available' | 'taken' | 'unknown';

export const initial: Values = {
  username: '',
  email: '',
  password: '',
  confirm: '',
  country: '',
  plan: 'free',
  newsletter: false,
  terms: false,
};

/** How strong a password looks, from 0 to 4. */
export function strength(password: string): number {
  if (!password) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter((kind) => kind.test(password)).length;
  return Math.min(4, Math.max(1, kinds - (password.length < 10 ? 1 : 0)));
}

/** Messages for the fields that are wrong now; `availability` is what the server said about the name. */
function validate(values: Values, availability: Availability): Partial<Record<Name, string>> {
  const errors: Partial<Record<Name, string>> = {};
  if (!/^[a-z0-9_]{3,20}$/i.test(values.username)) errors.username = 'Use 3 to 20 letters, digits or _.';
  else if (availability === 'taken') errors.username = 'This name is taken.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Enter an email address.';
  if (values.password.length < 8) errors.password = 'Use at least 8 characters.';
  else if (strength(values.password) < 2) errors.password = 'Mix in capitals, digits or symbols.';
  if (values.confirm !== values.password) errors.confirm = 'The passwords differ.';
  if (!values.country) errors.country = 'Choose a country.';
  if (!values.terms) errors.terms = 'Accept the terms to go on.';
  return errors;
}

export function createForm(availability: Accessor<Availability>) {
  const [values, setValues] = store<Values>({ ...initial });
  const [touched, setTouched] = store<Partial<Record<Name, boolean>>>({});
  const errors = memo(() => validate(values, availability()));
  return {
    values,
    errors,
    set: <K extends Name>(name: K, value: Values[K]) => setValues(name, value as never),
    touch: (name: Name) => setTouched(name, true),
    /** An error is shown once its field has been left, or the form was sent. */
    shown: (name: Name): string | undefined => (touched[name] ? errors()[name] : undefined),
    touchAll: () => setTouched(Object.fromEntries(Object.keys(initial).map((name) => [name, true]))),
    reset: () =>
      batch(() => {
        setValues(reconcile<Values>({ ...initial }));
        setTouched(reconcile<Partial<Record<Name, boolean>>>({}));
      }),
  };
}

export type Form = ReturnType<typeof createForm>;
