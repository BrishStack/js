import { Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { CartView } from './components/cart.js';
import { Catalog } from './components/catalog.js';
import { Checkout } from './components/checkout.js';
import { History } from './components/history.js';
import { checkingOut, message } from './state/checkout.js';
import { currencies, currency, setCurrency } from './state/currency.js';

function App() {
  // Only the header uses it: it stays here.
  const [showHistory, setShowHistory] = signal(false);
  return html`
    <header>
      <h1>Tea shop</h1>
      <select aria-label="Currency" value=${currency} onChange=${(e) => setCurrency(e.currentTarget.value)}>
        ${Object.keys(currencies).map((code) => html`<option value=${code}>${code}</option>`)}
      </select>
      <button type="button" aria-pressed=${() => String(showHistory())} onClick=${() => setShowHistory(!showHistory())}>
        History
      </button>
    </header>
    <p role="status">${message}</p>
    <div class="columns">
      ${Catalog()}
      <section>${CartView()}</section>
    </div>
    ${Show(live({ when: showHistory }, { children: History }))}
    ${Show(live({ when: checkingOut }, { children: Checkout }))}
  `;
}

/** Render the shop into `root`. Returns a function that removes it. */
export function mount(root) {
  return render(App, root);
}
