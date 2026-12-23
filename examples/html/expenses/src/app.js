import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';
import { ExpenseForm } from './components/expense-form.js';
import { ExpenseList, SummaryCards } from './components/expense-views.js';

function App() {
  const [dark, setDark] = signal(document.documentElement.classList.contains('dark'));

  function toggleTheme() {
    const next = !dark();
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
  }

  return html`
    <div class="grid gap-5">
      <header class="flex items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold tracking-tight">Expenses</h1>
          <p class="text-sm text-steel-500 dark:text-steel-400">Expense tracker styled with @brishstack/css and Vite.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm dark:border-steel-700 dark:text-steel-200" onClick="${toggleTheme}">
          ${() => (dark() ? 'Light mode' : 'Dark mode')}
        </button>
      </header>

      ${SummaryCards()} ${ExpenseForm()} ${ExpenseList()}
    </div>
  `;
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root) {
  return render(App, root);
}
