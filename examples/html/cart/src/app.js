import { Show, signal } from '@brishstack/js';
import { devtools } from '@brishstack/store/devtools';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { CartView } from './components/cart.js';
import { Catalog } from './components/catalog.js';
import { Checkout } from './components/checkout.js';
import { History } from './components/history.js';
import { Currency, currencies } from './lib/currency.js';
import { createCart } from './state/cart.js';

function App({ storage }) {
  const tools = devtools({ limit: 50 });
  const cart = createCart({ storage, middleware: [tools] });
  const [currency, setCurrency] = signal('USD');
  const [checkingOut, setCheckingOut] = signal(false);
  const [message, setMessage] = signal('');
  const [showHistory, setShowHistory] = signal(false);

  const confirm = () => {
    setMessage(`Order placed: ${cart.count()} items.`);
    cart.clear();
    setCheckingOut(false);
  };

  return Currency.Provider({
    value: currency,
    get children() {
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
          ${Catalog({ onAdd: cart.add })}
          <section>${CartView({ cart, onCheckout: () => setCheckingOut(true) })}</section>
        </div>
        ${Show(live({ when: showHistory }, { children: () => History({ tools }) }))}
        ${Show(
          live(
            { when: checkingOut },
            { children: () => Checkout({ cart, onConfirm: confirm, onCancel: () => setCheckingOut(false) }) },
          ),
        )}
      `;
    },
  });
}

/** Render the shop into `root`, keeping the cart in `storage`. Returns a function that removes it. */
export function mount(root, { storage }) {
  return render(() => App({ storage }), root);
}
