import { Portal } from '@brishstack/web';
import { cart } from '../state/cart.js';
import { placeOrder, setCheckingOut } from '../state/checkout.js';
import { money } from '../state/currency.js';

const cancel = () => setCheckingOut(false);

/** A dialog over the page, in a portal so that the cart's layout does not clip it. */
export function Checkout() {
  return (
    <Portal>
      <div class="backdrop">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
          on:keydown={(e: KeyboardEvent) => e.key === 'Escape' && cancel()}
        >
          <h2 id="checkout-title">Place the order?</h2>
          <p>
            {cart.count()} items for {money(cart.total())}
          </p>
          <button type="button" onClick={placeOrder}>
            Place order
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </div>
    </Portal>
  );
}
