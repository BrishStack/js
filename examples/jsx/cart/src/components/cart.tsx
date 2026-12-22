import { For, Show } from '@brishstack/js';
import { productById } from '../products.js';
import { cart, type CartItem } from '../state/cart.js';
import { setCheckingOut } from '../state/checkout.js';
import { money } from '../state/currency.js';

/** The lines of the cart. Rows follow the store's items, so a changed quantity keeps its row. */
export function CartView() {
  return (
    <div class="grid gap-4">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-bold tracking-tight text-stone-900">Cart ({cart.count()})</h2>
        <span class="badge badge-primary tabular-nums">{cart.count()} items</span>
      </div>
      <Show
        when={cart.count() > 0}
        fallback={<p class="hint empty py-8 text-sm text-stone-500">Your cart is empty.</p>}
      >
        <ul class="lines divide-y divide-stone-100">
          <For each={cart.state.items}>
            {(item: CartItem) => {
              const product = productById.get(item.id)!;
              return (
                <li class="py-3 flex items-center justify-between gap-3">
                  <span class="font-medium text-sm text-stone-900 flex-1 min-w-0 truncate">{product.name}</span>
                  <input
                    type="number"
                    min="0"
                    class="input input-sm w-16 text-center tabular-nums"
                    aria-label={`Quantity of ${product.name}`}
                    value={item.qty}
                    onChange={(e) => cart.setQuantity(item.id, e.currentTarget.valueAsNumber)}
                  />
                  <span class="text-sm font-semibold tabular-nums text-stone-800 w-16 text-right">
                    {money(item.qty * product.price)}
                  </span>
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm text-red-600 px-2"
                    onClick={() => cart.remove(item.id)}
                  >
                    Remove
                  </button>
                </li>
              );
            }}
          </For>
        </ul>
        <div class="border-t border-stone-200 pt-4 flex items-center justify-between">
          <p class="total text-base font-bold tabular-nums text-stone-900">Total: {money(cart.total())}</p>
          <button type="button" class="btn btn-primary" onClick={() => setCheckingOut(true)}>
            Check out
          </button>
        </div>
      </Show>
    </div>
  );
}
