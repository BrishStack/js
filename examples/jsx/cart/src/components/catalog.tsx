import { For } from '@brishstack/js';
import { useMoney } from '../lib/currency.js';
import { type Product, products } from '../products.js';

export function Catalog(props: { onAdd: (id: string) => void }) {
  const money = useMoney();
  return (
    <ul class="catalog">
      <For each={products}>
        {(product: Product) => (
          <li>
            <span>{product.name}</span>
            <span>{money(product.price)}</span>
            <button type="button" onClick={() => props.onAdd(product.id)}>
              Add
            </button>
          </li>
        )}
      </For>
    </ul>
  );
}
