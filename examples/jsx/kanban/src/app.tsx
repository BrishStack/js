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
    <div class="grid gap-5">
      <header class="sticky top-3 z-20 card bg-surface border border-line-subtle rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3.5 min-w-0">
          <div
            class="h-10 w-10 rounded-xl bg-blue-600 text-white grid place-items-center shadow-sm shrink-0 transition-transform hover:scale-105"
            aria-hidden="true"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="4" width="5" height="16" rx="1.5" />
              <rect x="10" y="4" width="4" height="10" rx="1.5" />
              <rect x="16" y="4" width="5" height="13" rx="1.5" />
            </svg>
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-lg sm:text-xl font-bold tracking-tight text-ink leading-none">Kanban Board</h1>
              <span class="badge badge-outline text-xs font-semibold tabular-nums border-line-subtle bg-canvas text-ink-muted">
                {board.doneCount()}/{board.totalCount()} done
              </span>
            </div>
            <p class="mt-1 text-xs text-ink-muted truncate">
              Track tasks across stages with live filtering &amp; drag-and-drop
            </p>
          </div>
        </div>

        <div class="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div class="grid gap-1 flex-1 sm:flex-none sm:w-40">
            <div class="flex items-center justify-between text-xs text-ink-muted tabular-nums">
              <span class="font-medium">Completion</span>
              <span class="font-semibold text-ink">{board.donePercent()}%</span>
            </div>
            <div class="h-2 w-full rounded-full bg-lane overflow-hidden">
              <div
                class="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${board.donePercent()}%` }}
              />
            </div>
          </div>

          <div class="hidden sm:block h-7 w-px bg-line-subtle" aria-hidden="true" />

          <button
            type="button"
            class="btn btn-outline btn-sm border-line-subtle bg-canvas text-ink hover:bg-lane hover:border-line gap-1.5 shrink-0 transition-colors"
            onClick={toggleTheme}
            aria-label={dark() ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {dark() ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
            <span>{dark() ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      <section class="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Board summary">
        <div class="metric-card card bg-surface border border-line-subtle border-t-2 border-t-slate-400 rounded-xl px-4 py-3 shadow-sm flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="status-dot bg-slate-400" aria-hidden="true" />
            <span class="text-xs font-semibold text-ink-muted">To do</span>
          </div>
          <span class="text-xl font-bold tabular-nums text-ink">{board.countByColumn().todo}</span>
        </div>
        <div class="metric-card card bg-surface border border-line-subtle border-t-2 border-t-blue-500 rounded-xl px-4 py-3 shadow-sm flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="status-dot bg-blue-500" aria-hidden="true" />
            <span class="text-xs font-semibold text-ink-muted">In progress</span>
          </div>
          <span class="text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {board.countByColumn().doing}
          </span>
        </div>
        <div class="metric-card card bg-surface border border-line-subtle border-t-2 border-t-emerald-500 rounded-xl px-4 py-3 shadow-sm flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="status-dot bg-emerald-500" aria-hidden="true" />
            <span class="text-xs font-semibold text-ink-muted">Done</span>
          </div>
          <span class="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {board.countByColumn().done}
          </span>
        </div>
      </section>

      <section class="card bg-surface border border-line-subtle rounded-2xl p-4 shadow-sm grid gap-3">
        <form class="flex flex-wrap gap-2 items-center" onSubmit={handleAdd}>
          <input
            type="text"
            name="title"
            class="input flex-1 min-w-52 bg-canvas border-line-subtle text-ink transition-colors"
            placeholder="Add a new task..."
            aria-label="New task title"
            value={title()}
            onInput={(event) => setTitle(event.currentTarget.value)}
          />
          <select
            name="priority"
            aria-label="New task priority"
            class="select bg-canvas border-line-subtle text-ink capitalize transition-colors"
            value={priority()}
            onChange={(event) => setPriority(event.currentTarget.value as Priority)}
          >
            <For each={PRIORITIES}>{(prio) => <option value={prio}>{prio}</option>}</For>
          </select>
          <button type="submit" class="btn btn-primary hover:bg-blue-700 transition-colors">
            Add task
          </button>
        </form>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-line-subtle">
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would add default border and padding to a toolbar of toggle buttons */}
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by priority">
            <span class="text-xs font-medium text-ink-muted mr-1">Priority:</span>
            <For each={filters}>
              {(prio) => (
                <button
                  type="button"
                  class={bx(
                    'btn btn-sm capitalize rounded-full px-3 transition-colors',
                    isPriorityFilter(prio)
                      ? 'btn-primary shadow-sm'
                      : 'btn-ghost text-ink-muted hover:text-ink hover:bg-lane',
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
            class="input input-sm w-full sm:w-60 bg-canvas border-line-subtle text-ink transition-colors"
            placeholder="Search tasks..."
            aria-label="Search tasks"
            value={searchQuery()}
            onInput={(event) => setSearchQuery(event.currentTarget.value)}
          />
        </div>
      </section>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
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
