import { For, Show, effect } from '@brishstack/js';
import { COLUMNS, type ColumnId, PRIORITIES, type Priority, board, editingId, setEditingId } from '../state/board.js';

export function EditDialog() {
  let dialog: HTMLDialogElement | undefined;

  effect(() => {
    const active = editingId() !== null;
    if (!dialog) return;
    if (active && !dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
    if (!active && dialog.open && typeof dialog.close === 'function') dialog.close();
  });

  function close() {
    setEditingId(null);
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click closes from the backdrop; Escape does the same through `onCancel`.
    <dialog
      ref={(el) => {
        dialog = el;
      }}
      class="kanban-dialog rounded-2xl border p-0 shadow-2xl w-full max-w-md"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialog) close();
      }}
    >
      <Show when={board.editingTask()}>
        {(task) => (
          <form
            class="grid"
            onSubmit={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <header class="flex items-center justify-between gap-3 px-5 py-4 border-b border-line-subtle">
              <div class="flex items-center gap-2">
                <span class="badge badge-outline font-mono text-xs border-line-subtle bg-canvas text-ink-muted">
                  #{task().id}
                </span>
                <h2 class="text-base font-bold text-ink">Edit task</h2>
              </div>
              <button
                type="button"
                class="icon-btn"
                aria-label="Close dialog"
                onClick={close}
              >
                ✕
              </button>
            </header>

            <div class="p-5 grid gap-4">
              <div class="grid gap-1.5">
                <label for="edit-title" class="label text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Title
                </label>
                <input
                  id="edit-title"
                  name="edit-title"
                  type="text"
                  class="input w-full bg-canvas border-line-subtle text-ink transition-colors"
                  value={task().title}
                  onInput={(event) => board.update(task().id, { title: event.currentTarget.value })}
                />
              </div>

              <div class="grid gap-1.5">
                <label for="edit-desc" class="label text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Description
                </label>
                <textarea
                  id="edit-desc"
                  name="edit-desc"
                  rows={3}
                  class="textarea w-full bg-canvas border-line-subtle text-ink transition-colors"
                  placeholder="Add notes or acceptance criteria..."
                  value={task().description}
                  onInput={(event) => board.update(task().id, { description: event.currentTarget.value })}
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div class="grid gap-1.5">
                  <label for="edit-column" class="label text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Status
                  </label>
                  <select
                    id="edit-column"
                    class="select w-full bg-canvas border-line-subtle text-ink transition-colors"
                    value={task().column}
                    onChange={(event) => board.update(task().id, { column: event.currentTarget.value as ColumnId })}
                  >
                    <For each={COLUMNS}>{(col) => <option value={col.id}>{col.label}</option>}</For>
                  </select>
                </div>
                <div class="grid gap-1.5">
                  <label for="edit-priority" class="label text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Priority
                  </label>
                  <select
                    id="edit-priority"
                    class="select w-full bg-canvas border-line-subtle text-ink capitalize transition-colors"
                    value={task().priority}
                    onChange={(event) => board.update(task().id, { priority: event.currentTarget.value as Priority })}
                  >
                    <For each={PRIORITIES}>{(prio) => <option value={prio}>{prio}</option>}</For>
                  </select>
                </div>
              </div>
            </div>

            <footer class="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-line-subtle bg-canvas/60">
              <button
                type="button"
                class="btn btn-danger btn-sm hover:bg-red-700 transition-colors"
                data-test="delete-task"
                onClick={() => board.remove(task().id)}
              >
                Delete
              </button>
              <button type="submit" class="btn btn-primary btn-sm hover:bg-blue-700 transition-colors">
                Done
              </button>
            </footer>
          </form>
        )}
      </Show>
    </dialog>
  );
}
