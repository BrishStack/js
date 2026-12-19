import { html } from '@brishstack/web/html';
import { CATEGORIES, expenses } from '../state/expenses.js';

export function ExpenseForm() {
  const today = new Date().toISOString().slice(0, 10);

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const ok = expenses.add({
      title: form.elements.title.value,
      amount: form.elements.amount.value,
      category: form.elements.category.value,
      date: form.elements.date.value || today,
    });
    if (!ok) return;
    form.reset();
    form.elements.date.value = today;
  }

  return html`
    <section class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-5">
      <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Add expense</h2>
      <form class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end" onSubmit="${handleSubmit}">
        <div class="sm:col-span-4">
          <label for="exp-title" class="label text-xs font-medium text-slate-600 dark:text-slate-400">Title</label>
          <input
            id="exp-title"
            name="title"
            type="text"
            class="input w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            placeholder="Coffee, groceries..."
            required
          />
        </div>
        <div class="sm:col-span-2">
          <label for="exp-amount" class="label text-xs font-medium text-slate-600 dark:text-slate-400">Amount</label>
          <input
            id="exp-amount"
            name="amount"
            type="number"
            step="any"
            min="0.01"
            class="input w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            placeholder="0.00"
            required
          />
        </div>
        <div class="sm:col-span-2">
          <label for="exp-category" class="label text-xs font-medium text-slate-600 dark:text-slate-400">Category</label>
          <select
            id="exp-category"
            name="category"
            class="select w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
          >
            ${CATEGORIES.map((cat) => html`<option value="${cat}">${cat}</option>`)}
          </select>
        </div>
        <div class="sm:col-span-2">
          <label for="exp-date" class="label text-xs font-medium text-slate-600 dark:text-slate-400">Date</label>
          <input
            id="exp-date"
            name="date"
            type="date"
            class="input w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            value="${today}"
          />
        </div>
        <div class="sm:col-span-2">
          <button type="submit" class="btn btn-primary w-full">Add</button>
        </div>
      </form>
    </section>
  `;
}
