import { bx } from '@brishstack/css/merge';
import { For, Show } from '@brishstack/js';
import {
  COLUMNS,
  type ColumnId,
  type Priority,
  type Task,
  board,
  draggedId,
  setDraggedId,
  setEditingId,
  tasksInColumn,
} from '../state/board.js';

const PRIORITY_BADGE: Record<Priority, string> = {
  low: 'badge-outline',
  medium: 'badge-warning',
  high: 'badge-danger',
};

function adjacentColumn(current: ColumnId, delta: -1 | 1): ColumnId | null {
  const index = COLUMNS.findIndex((c) => c.id === current);
  return COLUMNS[index + delta]?.id ?? null;
}

export function TaskCard(props: { task: Task }) {
  const prev = () => adjacentColumn(props.task.column, -1);
  const next = () => adjacentColumn(props.task.column, 1);

  return (
    <article
      class={bx('task-card', draggedId() === props.task.id && 'opacity-50')}
      data-test="task-card"
      data-task-id={String(props.task.id)}
      draggable="true"
      onDragStart={(event) => {
        setDraggedId(props.task.id);
        event.dataTransfer?.setData('text/plain', String(props.task.id));
      }}
      onDragEnd={() => setDraggedId(null)}
    >
      <div class="flex items-start justify-between gap-2">
        <h3 class="font-semibold text-sm leading-snug">{props.task.title}</h3>
        <span class={bx('badge text-xs capitalize shrink-0', PRIORITY_BADGE[props.task.priority])}>
          {props.task.priority}
        </span>
      </div>

      <Show when={props.task.description}>
        <p class="text-xs text-slate-600 dark:text-slate-400">{props.task.description}</p>
      </Show>

      <div class="flex flex-wrap items-center justify-between gap-1 pt-1">
        <div class="flex items-center gap-1">
          <Show when={prev()}>
            {(target) => (
              <button
                type="button"
                class="btn btn-ghost btn-sm px-2 py-1 text-xs"
                aria-label={`Move ${props.task.title} back`}
                onClick={() => board.move(props.task.id, target())}
              >
                ←
              </button>
            )}
          </Show>
          <Show when={next()}>
            {(target) => (
              <button
                type="button"
                class="btn btn-ghost btn-sm px-2 py-1 text-xs"
                aria-label={`Move ${props.task.title} forward`}
                onClick={() => board.move(props.task.id, target())}
              >
                →
              </button>
            )}
          </Show>
        </div>

        <button
          type="button"
          class="btn btn-outline btn-sm px-2 py-1 text-xs dark:border-slate-600 dark:text-slate-200"
          onClick={() => setEditingId(props.task.id)}
        >
          Edit
        </button>
      </div>
    </article>
  );
}

export function Column(props: { id: ColumnId; label: string }) {
  const tasks = () => tasksInColumn(props.id);

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    const raw = event.dataTransfer?.getData('text/plain');
    const id = Number(raw || draggedId());
    if (Number.isFinite(id) && id > 0) board.move(id, props.id);
    setDraggedId(null);
  }

  return (
    <section
      class="board-column"
      data-column={props.id}
      aria-label={props.label}
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      <header class="flex items-center justify-between px-1">
        <h2 class="text-sm font-bold tracking-tight">{props.label}</h2>
        <span class="badge badge-outline tabular-nums" data-test={`count-${props.id}`}>
          {tasks().length}
        </span>
      </header>

      <div class="grid gap-2.5">
        <For each={tasks()}>{(task) => <TaskCard task={task} />}</For>
        <Show when={tasks().length === 0}>
          <p class="text-xs text-slate-500 dark:text-slate-400 px-1 py-4 text-center">Drop tasks here</p>
        </Show>
      </div>
    </section>
  );
}
