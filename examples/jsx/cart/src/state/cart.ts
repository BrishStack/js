// The cart and the only code that changes it. Components import what they need from here.
import { defineStore } from '@brishstack/store/define';
import { devtools } from '@brishstack/store/devtools';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';
import { productById } from '../products.js';

export interface CartItem {
  id: string;
  qty: number;
}

const isItem = (item: unknown) => {
  const { id, qty } = (item ?? {}) as Partial<CartItem>;
  return typeof id === 'string' && productById.has(id) && Number.isInteger(qty) && (qty as number) > 0;
};

/** A log of the cart's changes, with a way back to each. First, so that it sees what is restored. */
export const tools = devtools({ limit: 50 });

export const cart = defineStore(
  { items: [] as CartItem[] },
  (set, state) => {
    const remove = (id: string) => set('items', (items) => items.filter((item) => item.id !== id));
    return {
      add(id: string) {
        if (state.items.some((item) => item.id === id))
          set(
            'items',
            (item) => item.id === id,
            'qty',
            (qty) => qty + 1,
          );
        else set('items', (items) => [...items, { id, qty: 1 }]);
      },
      setQuantity(id: string, qty: number) {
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
      total: () => state.items.reduce((sum, item) => sum + item.qty * (productById.get(item.id)?.price ?? 0), 0),
    }),
    middleware: [
      tools,
      persisted({
        key: 'cart',
        storage,
        validate: (data) => {
          const { items } = data as { items?: unknown };
          return Array.isArray(items) && items.every(isItem);
        },
      }),
    ],
  },
);
