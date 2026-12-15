import { For, Show, signal } from '@brishstack/js';
import { devtools } from '@brishstack/store/devtools';
import type { PersistStorage } from '@brishstack/store/persist';
import { render } from '@brishstack/web';
import { CartView } from './components/cart.js';
import { Catalog } from './components/catalog.js';
import { Checkout } from './components/checkout.js';
import { History } from './components/history.js';
import { Currency, type CurrencyCode, currencies } from './lib/currency.js';
import { createCart } from './state/cart.js';

function App(props: { storage: PersistStorage | (() => PersistStorage) }) {
  const tools = devtools({ limit: 50 });
  const cart = createCart({ storage: props.storage, middleware: [tools] });
  const [currency, setCurrency] = signal<CurrencyCode>('USD');
  const [checkingOut, setCheckingOut] = signal(false);
  const [message, setMessage] = signal('');
  const [showHistory, setShowHistory] = signal(false);

  const confirm = () => {
    setMessage(`Order placed: ${cart.count()} items.`);
    cart.clear();
    setCheckingOut(false);
  };

  return (
    <Currency.Provider value={currency}>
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
        <Catalog onAdd={cart.add} />
        <section>
          <CartView cart={cart} onCheckout={() => setCheckingOut(true)} />
        </section>
      </div>
      <Show when={showHistory()}>
        <History tools={tools} />
      </Show>
      <Show when={checkingOut()}>
        <Checkout cart={cart} onConfirm={confirm} onCancel={() => setCheckingOut(false)} />
      </Show>
    </Currency.Provider>
  );
}

/** Render the shop into `root`, keeping the cart in `storage`. Returns a function that removes it. */
export function mount(root: Element, options: { storage: PersistStorage | (() => PersistStorage) }) {
  return render(() => <App storage={options.storage} />, root);
}
