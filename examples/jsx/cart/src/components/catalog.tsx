import { For } from '@brishstack/js';
import { products, type Product } from '../products.js';
import { cart } from '../state/cart.js';
import { money } from '../state/currency.js';

export function Catalog() {
  return (
    <ul class="catalog">
      <For each={products}>
        {(product: Product) => (
          <li>
            <span>{product.name}</span>
            <span>{money(product.price)}</span>
            <button type="button" onClick={() => cart.add(product.id)}>
              Add
            </button>
          </li>
        )}
      </For>
    </ul>
  );
}
