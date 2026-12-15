import { For } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { useMoney } from '../lib/currency.js';
import { products } from '../products.js';

export function Catalog({ onAdd }) {
  const money = useMoney();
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
                <button type="button" onClick=${() => onAdd(product.id)}>Add</button>
              </li>
            `,
          },
        ),
      )}
    </ul>
  `;
}
