// What has been typed, and which fields have been left. Components import what they need.
import { batch } from '@brishstack/js';
import { reconcile, store } from '@brishstack/store';
import type { Account } from '../api.js';

export type Values = Account & { confirm: string };
export type Name = keyof Values;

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

export const [values, setValues] = store<Values>({ ...initial });
export const [touched, setTouched] = store<Partial<Record<Name, boolean>>>({});

export const set = <K extends Name>(name: K, value: Values[K]) => setValues(name, value as never);
export const touch = (name: Name) => setTouched(name, true);
export const touchAll = () => setTouched(Object.fromEntries(Object.keys(initial).map((name) => [name, true])));

export function reset() {
  batch(() => {
    setValues(reconcile<Values>({ ...initial }));
    setTouched(reconcile<Partial<Record<Name, boolean>>>({}));
  });
}
