// What the user searches for and which country is open. Components import what they need.
import { signal } from '@brishstack/js';
import { SEARCH_DELAY } from '../config.js';
import { debounced } from '../lib/debounce.js';

export const [query, setQuery] = signal('');
/** The query once typing has paused. */
export const term = debounced(query, SEARCH_DELAY);
export const [selected, setSelected] = signal<string | null>(null);
