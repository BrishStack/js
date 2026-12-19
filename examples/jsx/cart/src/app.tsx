import { bx } from '@brishstack/css/merge';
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
    <div class="grid gap-6">
      <header class="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-stone-900">Tea shop</h1>
          <p class="text-sm text-stone-500">Single-origin teas · powered by @brishstack/store &amp; @brishstack/css</p>
        </div>
        <div class="flex items-center gap-2">
          <select
            aria-label="Currency"
            class="select select-sm bg-white border-stone-300"
            value={currency()}
            onChange={(e) => setCurrency(e.currentTarget.value as CurrencyCode)}
          >
            <For each={Object.keys(currencies)}>{(code: string) => <option value={code}>{code}</option>}</For>
          </select>
          <button
            type="button"
            class={bx('btn btn-sm', showHistory() ? 'btn-primary' : 'btn-outline border-stone-300 bg-white')}
            aria-pressed={showHistory() ? 'true' : 'false'}
            onClick={() => setShowHistory(!showHistory())}
          >
            History
          </button>
        </div>
      </header>
      <Show when={message()}>
        <p role="status" class="alert alert-success text-sm">
          {message()}
        </p>
      </Show>
      <Show when={!message()}>
        <p role="status" class="sr-only" />
      </Show>
      <div class="columns grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div class="md:col-span-7">
          <Catalog />
        </div>
        <section class="md:col-span-5 card bg-white border border-stone-200 rounded-xl shadow-sm p-5">
          <CartView />
        </section>
      </div>
      <Show when={showHistory()}>
        <History />
      </Show>
      <Show when={checkingOut()}>
        <Checkout />
      </Show>
    </div>
  );
}

/** Render the shop into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
