// The cart and the only code that changes it. Components import what they need from here.
import { devtools } from '@brishstack/store/devtools';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';
import { productById } from '../products.js';

const isItem = (item) => productById.has(item?.id) && Number.isInteger(item.qty) && item.qty > 0;

/** A log of the cart's changes, with a way back to each. First, so that it sees what is restored. */
export const tools = devtools({ limit: 50 });

export const cart = defineStore(
  { items: [] },
  (set, state) => {
    const remove = (id) => set('items', (items) => items.filter((item) => item.id !== id));
    return {
      add(id) {
        if (state.items.some((item) => item.id === id))
          set(
            'items',
            (item) => item.id === id,
            'qty',
            (qty) => qty + 1,
          );
        else set('items', (items) => [...items, { id, qty: 1 }]);
      },
      setQuantity(id, qty) {
        if (qty > 0) set('items', (item) => item.id === id, 'qty', Math.floor(qty));
        else remove(id);
      },
      remove,
      clear() {
        set('items', []);
      },
    };
  },
  {
    derived: (state) => ({
      count: () => state.items.reduce((sum, item) => sum + item.qty, 0),
      total: () => state.items.reduce((sum, item) => sum + item.qty * productById.get(item.id).price, 0),
    }),
    middleware: [
      tools,
      persisted({ key: 'cart', storage, validate: (data) => Array.isArray(data.items) && data.items.every(isItem) }),
    ],
  },
);
