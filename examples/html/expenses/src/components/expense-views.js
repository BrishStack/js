import { For, Show } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { CATEGORIES, activeCategory, expenses, formatMoney, isCategory, setActiveCategory } from '../state/expenses.js';

export function SummaryCards() {
  return html`
    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Spending summary">
      <div class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Spent</p>
        <p class="mt-1 text-2xl font-bold tabular-nums" data-test="spent">${() => formatMoney(expenses.totalSpent())}</p>
      </div>

      <div class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Monthly budget</p>
        <div class="mt-1 flex items-center gap-2">
          <span class="text-2xl font-bold tabular-nums">$</span>
          <input
            type="number"
            name="budget"
            min="1"
            step="10"
            aria-label="Monthly budget"
            class="input input-sm w-28 font-semibold tabular-nums dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            .value="${() => String(expenses.state.budget)}"
            onChange="${(event) => expenses.setBudget(event.currentTarget.value)}"
          />
        </div>
      </div>

      <div class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Remaining</p>
        <p
          class="${() =>
            `mt-1 text-2xl font-bold tabular-nums ${
              expenses.remaining() < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}"
          data-test="remaining"
        >
          ${() => formatMoney(expenses.remaining())}
        </p>
      </div>
    </section>

    <section class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
      <div class="flex items-center justify-between text-sm mb-2">
        <span class="font-semibold">Budget usage</span>
        <span class="tabular-nums text-slate-600 dark:text-slate-400" data-test="usage">${() => `${expenses.usedPercent()}%`}</span>
      </div>
      <div class="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          class="${() =>
            `h-full rounded-full transition-all ${expenses.remaining() < 0 ? 'bg-red-500' : 'bg-blue-600'}`}"
          style="${() => `width: ${expenses.usedPercent()}%`}"
        ></div>
      </div>

      ${Show(
        live(
          { when: () => expenses.byCategory().length > 0 },
          {
            children: () => html`
              <div class="mt-4 grid gap-2">
                ${For(
                  live(
                    { each: expenses.byCategory },
                    {
                      children: (row) => html`
                        <div class="grid grid-cols-12 items-center gap-2 text-xs">
                          <span class="col-span-3 font-medium text-slate-700 dark:text-slate-300">${row.category}</span>
                          <div class="col-span-7 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              class="h-full rounded-full bg-slate-600 dark:bg-slate-400"
                              style="${() => `width: ${Math.max(4, Math.round((row.amount / Math.max(1, expenses.totalSpent())) * 100))}%`}"
                            ></div>
                          </div>
                          <span class="col-span-2 text-right tabular-nums text-slate-600 dark:text-slate-400">${formatMoney(row.amount)}</span>
                        </div>
                      `,
                    },
                  ),
                )}
              </div>
            `,
          },
        ),
      )}
    </section>
  `;
}

export function ExpenseList() {
  const filterTabs = ['All', ...CATEGORIES];

  return html`
    <section class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          ${For(
            live(
              { each: () => filterTabs },
              {
                children: (cat) => html`
                  <button
                    type="button"
                    class="${() =>
                      `btn btn-sm ${
                        isCategory(cat)
                          ? 'btn-primary'
                          : 'btn-ghost text-slate-600 dark:text-slate-300'
                      }`}"
                    aria-pressed="${() => String(isCategory(cat))}"
                    onClick="${() => setActiveCategory(cat)}"
                  >
                    ${cat}
                  </button>
                `,
              },
            ),
          )}
        </div>
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums" data-test="filtered-total">
          ${() => `${activeCategory()}: ${formatMoney(expenses.filteredTotal())}`}
        </span>
      </div>

      ${Show(
        live(
          {
            when: () => expenses.visible().length > 0,
            fallback: () => html`<p class="empty py-6 text-sm text-slate-500 dark:text-slate-400" data-test="empty">No expenses in this category.</p>`,
          },
          {
            children: () => html`
              <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                ${For(
                  live(
                    { each: expenses.visible },
                    {
                      children: (item) => html`
                        <li class="expense-row flex items-center justify-between gap-3 py-3">
                          <div class="min-w-0">
                            <p class="font-medium text-sm truncate">${item.title}</p>
                            <div class="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span class="badge badge-outline">${item.category}</span>
                              <span>${item.date}</span>
                            </div>
                          </div>
                          <div class="flex items-center gap-3 shrink-0">
                            <span class="font-semibold text-sm tabular-nums">${formatMoney(item.amount)}</span>
                            <button
                              type="button"
                              class="btn btn-sm btn-ghost text-red-600 dark:text-red-400"
                              aria-label="${`Delete ${item.title}`}"
                              onClick="${() => expenses.remove(item.id)}"
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      `,
                    },
                  ),
                )}
              </ul>
            `,
          },
        ),
      )}
    </section>
  `;
}
