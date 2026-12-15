import { For, Show } from '@brishstack/js';
import { useMoney } from '../lib/currency.js';
import { productById } from '../products.js';
import type { Cart, CartItem } from '../state/cart.js';

/** The lines of the cart. Rows follow the store's items, so a changed quantity keeps its row. */
export function CartView(props: { cart: Cart; onCheckout: () => void }) {
  const money = useMoney();
  const { cart } = props;
  return (
    <>
      <h2>Cart ({cart.count()})</h2>
      <Show when={cart.count() > 0} fallback={<p class="hint">Your cart is empty.</p>}>
        <ul class="lines">
          <For each={cart.state.items}>
            {(item: CartItem) => {
              const product = productById.get(item.id)!;
              return (
                <li>
                  <span>{product.name}</span>
                  <input
                    type="number"
                    min="0"
                    aria-label={`Quantity of ${product.name}`}
                    value={item.qty}
                    onChange={(e) => cart.setQuantity(item.id, e.currentTarget.valueAsNumber)}
                  />
                  <span>{money(item.qty * product.price)}</span>
                  <button type="button" onClick={() => cart.remove(item.id)}>
                    Remove
                  </button>
                </li>
              );
            }}
          </For>
        </ul>
        <p class="total">Total: {money(cart.total())}</p>
        <button type="button" onClick={props.onCheckout}>
          Check out
        </button>
      </Show>
    </>
  );
}
