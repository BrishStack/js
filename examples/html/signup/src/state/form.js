// What has been typed, and which fields have been left. Components import what they need.
import { batch } from '@brishstack/js';
import { reconcile, store } from '@brishstack/store';

export const initial = {
  username: '',
  email: '',
  password: '',
  confirm: '',
  country: '',
  plan: 'free',
  newsletter: false,
  terms: false,
};

export const [values, setValues] = store({ ...initial });
const [touched, setTouched] = store({});
export { touched };

export const set = (name, value) => setValues(name, value);
export const touch = (name) => setTouched(name, true);
export const touchAll = () => setTouched(Object.fromEntries(Object.keys(initial).map((name) => [name, true])));

export function reset() {
  batch(() => {
    setValues(reconcile({ ...initial }));
    setTouched(reconcile({}));
  });
}
