import { For, Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { CartView } from './components/cart.js';
import { Catalog } from './components/catalog.js';
import { Checkout } from './components/checkout.js';
import { History } from './components/history.js';
import { checkingOut, message } from './state/checkout.js';
import { type CurrencyCode, currencies, currency, setCurrency } from './state/currency.js';

function App() {
  // Only the header uses it: it stays here.
  const [showHistory, setShowHistory] = signal(false);
  return (
    <>
      <header>
        <h1>Tea shop</h1>
        <select
          aria-label="Currency"
          value={currency()}
          onChange={(e) => setCurrency(e.currentTarget.value as CurrencyCode)}
        >
          <For each={Object.keys(currencies)}>{(code: string) => <option value={code}>{code}</option>}</For>
        </select>
        <button
          type="button"
          aria-pressed={showHistory() ? 'true' : 'false'}
          onClick={() => setShowHistory(!showHistory())}
        >
          History
        </button>
      </header>
      <p role="status">{message()}</p>
      <div class="columns">
        <Catalog />
        <section>
          <CartView />
        </section>
      </div>
      <Show when={showHistory()}>
        <History />
      </Show>
      <Show when={checkingOut()}>
        <Checkout />
      </Show>
    </>
  );
}

/** Render the shop into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
