import { For } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { tools } from '../state/cart.js';

/** What devtools logged, newest last, with a way back to each state. */
export function History() {
  return html`
    <section class="history">
      <h2>History</h2>
      <ol>
        ${For(
          live(
            { each: tools.history },
            {
              children: (entry, index) => html`
                <li>
                  <code>${entry.name}(${entry.args.map((arg) => JSON.stringify(arg)).join(', ')})</code>
                  <button type="button" onClick=${() => tools.jump(index())}>Go back here</button>
                </li>
              `,
            },
          ),
        )}
      </ol>
    </section>
  `;
}
