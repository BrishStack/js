import { bx } from '@brishstack/css/merge';
import { For, Show } from '@brishstack/js';
import {
  COLUMNS,
  type ColumnId,
  type Priority,
  type Task,
  board,
  dragOverColumn,
  draggedId,
  setDragOverColumn,
  setDraggedId,
  setEditingId,
  tasksInColumn,
} from '../state/board.js';

const PRIORITY_BADGE: Record<Priority, string> = {
  low: 'badge-outline border-line-subtle text-ink-muted',
  medium: 'badge-warning',
  high: 'badge-danger',
};

const PRIORITY_ACCENT: Record<Priority, string> = {
  low: 'border-l-4 border-l-steel-400 dark:border-l-steel-500',
  medium: 'border-l-4 border-l-mango-500',
  high: 'border-l-4 border-l-lotus-500',
};

const COLUMN_DOT: Record<ColumnId, string> = {
  todo: 'bg-steel-400 dark:bg-steel-500',
  doing: 'bg-cobalt-500',
  done: 'bg-jade-500',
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
      class={bx(
        'task-card',
        PRIORITY_ACCENT[props.task.priority],
        draggedId() === props.task.id && 'opacity-40 scale-95',
      )}
      tabindex={0}
      data-test="task-card"
      data-task-id={String(props.task.id)}
      draggable="true"
      onDragStart={(event) => {
        setDraggedId(props.task.id);
        event.dataTransfer?.setData('text/plain', String(props.task.id));
      }}
      onDragEnd={() => {
        setDraggedId(null);
        setDragOverColumn(null);
      }}
    >
      <div class="flex items-start justify-between gap-2.5">
        <div class="min-w-0">
          <span class="text-xs font-mono text-ink-muted">#{props.task.id}</span>
          <h3 class="font-semibold text-sm leading-snug text-ink mt-0.5">{props.task.title}</h3>
        </div>
        <span class={bx('badge text-xs font-semibold capitalize shrink-0', PRIORITY_BADGE[props.task.priority])}>
          {props.task.priority}
        </span>
      </div>

      <Show when={props.task.description}>
        <p class="text-xs leading-relaxed text-ink-muted">{props.task.description}</p>
      </Show>

      <div class="flex items-center justify-between gap-2 pt-2 border-t border-line-subtle">
        <div class="flex items-center gap-1">
          <Show when={prev()}>
            {(target) => (
              <button
                type="button"
                class="icon-btn"
                aria-label={`Move ${props.task.title} back`}
                title={`Move to ${COLUMNS.find((c) => c.id === target())?.label ?? target()}`}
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
                class="icon-btn"
                aria-label={`Move ${props.task.title} forward`}
                title={`Move to ${COLUMNS.find((c) => c.id === target())?.label ?? target()}`}
                onClick={() => board.move(props.task.id, target())}
              >
                →
              </button>
            )}
          </Show>
        </div>

        <button
          type="button"
          class="btn btn-outline btn-sm px-2.5 py-1 text-xs border-line-subtle bg-canvas text-ink hover:bg-lane hover:border-line transition-colors"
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
  const isOver = () => dragOverColumn() === props.id;

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    if (!isOver()) setDragOverColumn(props.id);
  }

  function handleDragLeave(event: DragEvent) {
    const next = event.relatedTarget as Node | null;
    const target = event.currentTarget as HTMLElement;
    if (!next || !target.contains(next)) {
      if (isOver()) setDragOverColumn(null);
    }
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    const raw = event.dataTransfer?.getData('text/plain');
    const id = Number(raw || draggedId());
    if (Number.isFinite(id) && id > 0) board.move(id, props.id);
    setDraggedId(null);
    setDragOverColumn(null);
  }

  return (
    <section
      class={bx('board-column', isOver() && 'board-column-over')}
      data-column={props.id}
      aria-label={props.label}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header class="flex items-center justify-between gap-2 px-1 pb-1">
        <div class="flex items-center gap-2">
          <span class={bx('status-dot', COLUMN_DOT[props.id])} aria-hidden="true" />
          <h2 class="text-sm font-bold tracking-tight text-ink">{props.label}</h2>
        </div>
        <span
          class="badge badge-outline text-xs font-semibold tabular-nums border-line-subtle bg-surface text-ink-muted"
          data-test={`count-${props.id}`}
        >
          {tasks().length}
        </span>
      </header>

      <div class="grid gap-2.5">
        <For each={tasks()}>{(task) => <TaskCard task={task} />}</For>
        <Show when={tasks().length === 0}>
          <div class="drop-zone">Drop tasks here</div>
        </Show>
      </div>
    </section>
  );
}
