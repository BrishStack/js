import { bx } from '@brishstack/css/merge';
import { For, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { Column } from './components/board-column.js';
import { EditDialog } from './components/edit-dialog.js';
import {
  COLUMNS,
  PRIORITIES,
  type Priority,
  board,
  isPriorityFilter,
  searchQuery,
  setPriorityFilter,
  setSearchQuery,
} from './state/board.js';

function App() {
  const [title, setTitle] = signal('');
  const [priority, setPriority] = signal<Priority>('medium');
  const [dark, setDark] = signal(document.documentElement.classList.contains('dark'));

  function toggleTheme() {
    const next = !dark();
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
  }

  function handleAdd(event: SubmitEvent) {
    event.preventDefault();
    board.add(title(), 'todo', priority());
    setTitle('');
  }

  const filters: ('all' | Priority)[] = ['all', ...PRIORITIES];

  return (
    <div class="grid gap-6">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold tracking-tight">Kanban Board</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            BrishStack JSX + @brishstack/css Vite plugin with bx() merging.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-outline btn-sm dark:border-slate-700 dark:text-slate-200"
          onClick={toggleTheme}
        >
          {dark() ? 'Light mode' : 'Dark mode'}
        </button>
      </header>

      <section class="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm grid gap-3">
        <form class="flex flex-wrap gap-2 items-center" onSubmit={handleAdd}>
          <input
            type="text"
            name="title"
            class="input flex-1 min-w-48 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            placeholder="Add a new task..."
            aria-label="New task title"
            value={title()}
            onInput={(event) => setTitle(event.currentTarget.value)}
          />
          <select
            name="priority"
            aria-label="New task priority"
            class="select dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            value={priority()}
            onChange={(event) => setPriority(event.currentTarget.value as Priority)}
          >
            <For each={PRIORITIES}>{(prio) => <option value={prio}>{prio}</option>}</For>
          </select>
          <button type="submit" class="btn btn-primary">
            Add task
          </button>
        </form>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter by priority">
            <For each={filters}>
              {(prio) => (
                <button
                  type="button"
                  class={bx(
                    'btn btn-sm capitalize',
                    isPriorityFilter(prio) ? 'btn-primary' : 'btn-ghost text-slate-600 dark:text-slate-300',
                  )}
                  aria-pressed={String(isPriorityFilter(prio))}
                  onClick={() => setPriorityFilter(prio)}
                >
                  {prio}
                </button>
              )}
            </For>
          </div>
          <input
            type="search"
            name="search"
            class="input input-sm w-56 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
            placeholder="Search tasks..."
            aria-label="Search tasks"
            value={searchQuery()}
            onInput={(event) => setSearchQuery(event.currentTarget.value)}
          />
        </div>
      </section>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <For each={COLUMNS}>{(col) => <Column id={col.id} label={col.label} />}</For>
      </div>

      <EditDialog />
    </div>
  );
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
