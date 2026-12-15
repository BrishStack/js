// The cart and the only code that changes it. No markup here.
import { defineStore, type Middleware } from '@brishstack/store/define';
import { type PersistStorage, persisted } from '@brishstack/store/persist';
import { productById } from '../products.js';

export interface CartItem {
  id: string;
  qty: number;
}

const isItem = (item: unknown) => {
  const { id, qty } = (item ?? {}) as Partial<CartItem>;
  return typeof id === 'string' && productById.has(id) && Number.isInteger(qty) && (qty as number) > 0;
};

/** `middleware` comes first, so that a devtools log sees what the cart restores. */
export function createCart(options: { storage: PersistStorage | (() => PersistStorage); middleware?: Middleware[] }) {
  return defineStore(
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
        ...(options.middleware ?? []),
        persisted({
          key: 'cart',
          storage: options.storage,
          validate: (data) => {
            const { items } = data as { items?: unknown };
            return Array.isArray(items) && items.every(isItem);
          },
        }),
      ],
    },
  );
}

export type Cart = ReturnType<typeof createCart>;
