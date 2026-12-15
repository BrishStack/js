import { Portal } from '@brishstack/web';
import { useMoney } from '../lib/currency.js';
import type { Cart } from '../state/cart.js';

/** A dialog over the page, in a portal so that the cart's layout does not clip it. */
export function Checkout(props: { cart: Cart; onConfirm: () => void; onCancel: () => void }) {
  const money = useMoney();
  return (
    <Portal>
      <div class="backdrop">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
          on:keydown={(e: KeyboardEvent) => e.key === 'Escape' && props.onCancel()}
        >
          <h2 id="checkout-title">Place the order?</h2>
          <p>
            {props.cart.count()} items for {money(props.cart.total())}
          </p>
          <button type="button" onClick={props.onConfirm}>
            Place order
          </button>
          <button type="button" onClick={props.onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </Portal>
  );
}
