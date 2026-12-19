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
    <dialog
      ref={(el) => {
        dialog = el;
      }}
      class="kanban-dialog rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-0 shadow-xl w-full max-w-md"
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
            class="p-5 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <div class="flex items-center justify-between">
              <h2 class="text-base font-bold">Edit task</h2>
              <button type="button" class="btn btn-ghost btn-sm" onClick={close}>
                Close
              </button>
            </div>

            <div>
              <label for="edit-title" class="label text-xs font-medium">Title</label>
              <input
                id="edit-title"
                name="edit-title"
                type="text"
                class="input w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
                value={task().title}
                onInput={(event) => board.update(task().id, { title: event.currentTarget.value })}
              />
            </div>

            <div>
              <label for="edit-desc" class="label text-xs font-medium">Description</label>
              <textarea
                id="edit-desc"
                name="edit-desc"
                rows={3}
                class="textarea w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
                value={task().description}
                onInput={(event) => board.update(task().id, { description: event.currentTarget.value })}
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="edit-column" class="label text-xs font-medium">Column</label>
                <select
                  id="edit-column"
                  class="select w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
                  value={task().column}
                  onChange={(event) => board.update(task().id, { column: event.currentTarget.value as ColumnId })}
                >
                  <For each={COLUMNS}>{(col) => <option value={col.id}>{col.label}</option>}</For>
                </select>
              </div>
              <div>
                <label for="edit-priority" class="label text-xs font-medium">Priority</label>
                <select
                  id="edit-priority"
                  class="select w-full dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100"
                  value={task().priority}
                  onChange={(event) => board.update(task().id, { priority: event.currentTarget.value as Priority })}
                >
                  <For each={PRIORITIES}>{(prio) => <option value={prio}>{prio}</option>}</For>
                </select>
              </div>
            </div>

            <div class="flex items-center justify-between pt-2">
              <button
                type="button"
                class="btn btn-danger btn-sm"
                data-test="delete-task"
                onClick={() => board.remove(task().id)}
              >
                Delete
              </button>
              <button type="submit" class="btn btn-primary btn-sm">
                Done
              </button>
            </div>
          </form>
        )}
      </Show>
    </dialog>
  );
}
