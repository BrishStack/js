import { Portal } from '@brishstack/web';
import { cart } from '../state/cart.js';
import { placeOrder, setCheckingOut } from '../state/checkout.js';
import { money } from '../state/currency.js';

const cancel = () => setCheckingOut(false);

/** A dialog over the page, in a portal so that the cart's layout does not clip it. */
export function Checkout() {
  return (
    <Portal>
      <div class="backdrop fixed inset-0 bg-stone-950/50 grid place-items-center p-4 z-50">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
          class="card bg-white border border-stone-200 rounded-xl shadow-xl p-6 w-full max-w-sm grid gap-4"
          on:keydown={(e: KeyboardEvent) => e.key === 'Escape' && cancel()}
        >
          <div>
            <h2 id="checkout-title" class="text-lg font-bold text-stone-900">
              Place the order?
            </h2>
            <p class="mt-1 text-sm text-stone-600 tabular-nums">
              {cart.count()} items for {money(cart.total())}
            </p>
          </div>
          <div class="flex items-center justify-end gap-2">
            <button type="button" class="btn btn-outline btn-sm" onClick={cancel}>
              Cancel
            </button>
            <button type="button" class="btn btn-primary btn-sm" onClick={placeOrder}>
              Place order
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
