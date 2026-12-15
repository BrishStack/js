// Whether the user name is free, asked once typing pauses and the name has the right form.
import { resource } from '@brishstack/js/async';
import { api } from '../api.js';
import { NAME_DELAY } from '../config.js';
import { debounced } from '../lib/debounce.js';
import { values } from './form.js';

export const NAME = /^[a-z0-9_]{3,20}$/i;
export type Availability = 'checking' | 'available' | 'taken' | 'unknown';

const typed = debounced(() => values.username, NAME_DELAY);
const [check] = resource(
  () => NAME.test(typed()) && typed(),
  (name, { signal }) => api.available(name, { signal }),
);

export function availability(): Availability {
  if (values.username !== typed() || check.loading) return 'checking';
  if (check.state !== 'ready') return 'unknown';
  return check() ? 'available' : 'taken';
}
