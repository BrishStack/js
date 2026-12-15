import { Portal } from '@brishstack/web';
import { html } from '@brishstack/web/html';
import { useMoney } from '../lib/currency.js';

/** A dialog over the page, in a portal so that the cart's layout does not clip it. */
export function Checkout({ cart, onConfirm, onCancel }) {
  const money = useMoney();
  return Portal({
    get children() {
      return html`
        <div class="backdrop">
          <div role="dialog" aria-modal="true" aria-labelledby="checkout-title" on:keydown=${(e) => e.key === 'Escape' && onCancel()}>
            <h2 id="checkout-title">Place the order?</h2>
            <p>${cart.count} items for ${() => money(cart.total())}</p>
            <button type="button" onClick=${onConfirm}>Place order</button>
            <button type="button" onClick=${onCancel}>Cancel</button>
          </div>
        </div>
      `;
    },
  });
}
