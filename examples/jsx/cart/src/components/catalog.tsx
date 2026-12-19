import { For } from '@brishstack/js';
import { products, type Product } from '../products.js';
import { cart } from '../state/cart.js';
import { money } from '../state/currency.js';

export function Catalog() {
  return (
    <ul class="catalog grid grid-cols-1 sm:grid-cols-2 gap-4">
      <For each={products}>
        {(product: Product) => (
          <li class="card bg-white border border-stone-200 rounded-xl shadow-sm p-5 flex flex-col justify-between gap-4">
            <div class="flex items-start justify-between gap-2">
              <span class="font-semibold text-base text-stone-900">{product.name}</span>
              <span class="badge badge-outline font-semibold tabular-nums shrink-0">{money(product.price)}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm self-end" onClick={() => cart.add(product.id)}>
              Add
            </button>
          </li>
        )}
      </For>
    </ul>
  );
}
