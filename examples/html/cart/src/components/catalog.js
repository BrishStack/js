import { For } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { cart } from '../state/cart.js';
import { money } from '../state/currency.js';
import { products } from '../products.js';

export function Catalog() {
  return html`
    <ul class="catalog">
      ${For(
        live(
          { each: () => products },
          {
            children: (product) => html`
              <li>
                <span>${product.name}</span>
                <span>${() => money(product.price)}</span>
                <button type="button" onClick=${() => cart.add(product.id)}>Add</button>
              </li>
            `,
          },
        ),
      )}
    </ul>
  `;
}
