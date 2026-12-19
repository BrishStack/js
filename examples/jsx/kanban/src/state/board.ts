import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

export type ColumnId = 'todo' | 'doing' | 'done';
export type Priority = 'low' | 'medium' | 'high';

export interface Task {
  id: number;
  title: string;
  description: string;
  column: ColumnId;
  priority: Priority;
}

export const COLUMNS: { id: ColumnId; label: string }[] = [
  { id: 'todo', label: 'To do' },
  { id: 'doing', label: 'In progress' },
  { id: 'done', label: 'Done' },
];

export const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

const SEED: Task[] = [
  {
    id: 1,
    title: 'Design token scale',
    description: 'Confirm surface, border and brand colors across light and dark themes.',
    column: 'todo',
    priority: 'high',
  },
  {
    id: 2,
    title: 'Wire Vite plugin',
    description: 'Compile @brishstack/css with HMR and production minification.',
    column: 'doing',
    priority: 'medium',
  },
  {
    id: 3,
    title: 'Write unit tests',
    description: 'Cover creating, moving, filtering and persisting board tasks.',
    column: 'done',
    priority: 'low',
  },
];

const isColumn = (value: unknown): value is ColumnId => value === 'todo' || value === 'doing' || value === 'done';
const isPriority = (value: unknown): value is Priority => value === 'low' || value === 'medium' || value === 'high';

const isTask = (value: unknown): value is Task => {
  if (!value || typeof value !== 'object') return false;
  const task = value as Partial<Task>;
  return (
    typeof task.id === 'number' &&
    typeof task.title === 'string' &&
    typeof task.description === 'string' &&
    isColumn(task.column) &&
    isPriority(task.priority)
  );
};

const isSaved = (data: unknown): data is { tasks: Task[] } =>
  !!data &&
  typeof data === 'object' &&
  Array.isArray((data as { tasks?: unknown }).tasks) &&
  (data as { tasks: unknown[] }).tasks.every(isTask);

export const [priorityFilter, setPriorityFilter] = signal<'all' | Priority>('all');
export const isPriorityFilter = createSelector(priorityFilter);
export const [searchQuery, setSearchQuery] = signal('');
export const [draggedId, setDraggedId] = signal<number | null>(null);
export const [dragOverColumn, setDragOverColumn] = signal<ColumnId | null>(null);
export const [editingId, setEditingId] = signal<number | null>(null);

export const board = defineStore(
  { tasks: SEED },
  (set, state) => ({
    add(title: string, column: ColumnId = 'todo', priority: Priority = 'medium') {
      const clean = title.trim();
      if (!clean) return;
      const id = Math.max(0, ...state.tasks.map((t) => t.id)) + 1;
      set('tasks', (list) => [...list, { id, title: clean, description: '', column, priority }]);
    },
    move(id: number, column: ColumnId) {
      set(
        'tasks',
        (t) => t.id === id,
        'column',
        column,
      );
    },
    update(id: number, patch: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'column'>>) {
      set('tasks', (list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    remove(id: number) {
      set('tasks', (list) => list.filter((t) => t.id !== id));
      if (editingId() === id) setEditingId(null);
    },
  }),
  {
    derived: (state) => ({
      filtered: () => {
        const prio = priorityFilter();
        const q = searchQuery().trim().toLowerCase();
        return state.tasks.filter((task) => {
          if (prio !== 'all' && task.priority !== prio) return false;
          if (!q) return true;
          return task.title.toLowerCase().includes(q) || task.description.toLowerCase().includes(q);
        });
      },
      editingTask: () => state.tasks.find((task) => task.id === editingId()) ?? null,
      totalCount: () => state.tasks.length,
      doneCount: () => state.tasks.filter((task) => task.column === 'done').length,
      donePercent: () => {
        if (state.tasks.length === 0) return 0;
        const done = state.tasks.filter((task) => task.column === 'done').length;
        return Math.round((done / state.tasks.length) * 100);
      },
      countByColumn: () => ({
        todo: state.tasks.filter((task) => task.column === 'todo').length,
        doing: state.tasks.filter((task) => task.column === 'doing').length,
        done: state.tasks.filter((task) => task.column === 'done').length,
      }),
    }),
    middleware: [persisted({ key: 'kanban', storage, validate: isSaved })],
  },
);

export const tasksInColumn = (column: ColumnId) => board.filtered().filter((task) => task.column === column);
