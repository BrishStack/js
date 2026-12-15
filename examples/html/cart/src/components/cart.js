import { For, Show } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { cart } from '../state/cart.js';
import { setCheckingOut } from '../state/checkout.js';
import { money } from '../state/currency.js';
import { productById } from '../products.js';

/** The lines of the cart. Rows follow the store's items, so a changed quantity keeps its row. */
export function CartView() {
  const line = (item) => {
    const product = productById.get(item.id);
    return html`
      <li>
        <span>${product.name}</span>
        <input
          type="number"
          min="0"
          aria-label=${`Quantity of ${product.name}`}
          value=${() => item.qty}
          onChange=${(e) => cart.setQuantity(item.id, e.currentTarget.valueAsNumber)}
        />
        <span>${() => money(item.qty * product.price)}</span>
        <button type="button" onClick=${() => cart.remove(item.id)}>Remove</button>
      </li>
    `;
  };
  return html`
    <h2>Cart (${cart.count})</h2>
    ${Show(
      live(
        { when: () => cart.count() > 0 },
        {
          fallback: html`<p class="hint">Your cart is empty.</p>`,
          children: () => html`
            <ul class="lines">${For(live({ each: () => cart.state.items }, { children: line }))}</ul>
            <p class="total">Total: ${() => money(cart.total())}</p>
            <button type="button" onClick=${() => setCheckingOut(true)}>Check out</button>
          `,
        },
      ),
    )}
  `;
}
