import { createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

export interface Note {
  id: number;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  updatedAt: number;
}

const SEED_NOTES: Note[] = [
  {
    id: 1,
    title: 'Welcome to Notes',
    body: '## Quick tips\n- Use **Preview** to render headings, lists, quotes and `inline code`.\n- Pin important notes to keep them at the top.\n> Everything is saved locally and rendered safely without innerHTML.',
    tags: ['guide'],
    pinned: true,
    updatedAt: 1734500000000,
  },
  {
    id: 2,
    title: 'Release checklist',
    body: '### Before tagging\n- Run `npm test`\n- Check `npm run typecheck`\n- Verify `npm run build`',
    tags: ['work'],
    pinned: false,
    updatedAt: 1734400000000,
  },
];

const isNote = (value: unknown): value is Note => {
  if (!value || typeof value !== 'object') return false;
  const note = value as Partial<Note>;
  return (
    typeof note.id === 'number' &&
    typeof note.title === 'string' &&
    typeof note.body === 'string' &&
    Array.isArray(note.tags) &&
    note.tags.every((t) => typeof t === 'string') &&
    typeof note.pinned === 'boolean' &&
    typeof note.updatedAt === 'number'
  );
};

const isSaved = (data: unknown): data is { notes: Note[] } =>
  !!data &&
  typeof data === 'object' &&
  Array.isArray((data as { notes?: unknown }).notes) &&
  (data as { notes: unknown[] }).notes.every(isNote);

export const [query, setQuery] = signal('');
export const [activeTag, setActiveTag] = signal<string | null>(null);
export const [selectedId, setSelectedId] = signal<number | null>(1);
export const [previewMode, setPreviewMode] = signal(false);

export const isSelected = createSelector(selectedId);
export const isActiveTag = createSelector(activeTag);

export const notesStore = defineStore(
  { notes: SEED_NOTES },
  (set, state) => ({
    create() {
      const id = Math.max(0, ...state.notes.map((n) => n.id)) + 1;
      const created: Note = {
        id,
        title: 'Untitled note',
        body: '',
        tags: activeTag() ? [activeTag()!] : [],
        pinned: false,
        updatedAt: Date.now(),
      };
      set('notes', (list) => [created, ...list]);
      setSelectedId(id);
      setPreviewMode(false);
    },
    updateTitle(id: number, title: string) {
      set('notes', (list) => list.map((n) => (n.id === id ? { ...n, title, updatedAt: Date.now() } : n)));
    },
    updateBody(id: number, body: string) {
      set('notes', (list) => list.map((n) => (n.id === id ? { ...n, body, updatedAt: Date.now() } : n)));
    },
    updateTags(id: number, raw: string) {
      const tags = [
        ...new Set(
          raw
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      ];
      set('notes', (list) => list.map((n) => (n.id === id ? { ...n, tags, updatedAt: Date.now() } : n)));
    },
    togglePin(id: number) {
      set('notes', (list) => list.map((n) => (n.id === id ? { ...n, pinned: !n.pinned, updatedAt: Date.now() } : n)));
    },
    remove(id: number) {
      const next = state.notes.filter((n) => n.id !== id);
      set('notes', next);
      if (selectedId() === id) {
        setSelectedId(next[0]?.id ?? null);
      }
    },
  }),
  {
    derived: (state) => ({
      allTags: () => [...new Set(state.notes.flatMap((n) => n.tags))].sort(),
      visible: () => {
        const q = query().trim().toLowerCase();
        const tag = activeTag();
        return state.notes
          .filter((n) => {
            if (tag && !n.tags.includes(tag)) return false;
            if (!q) return true;
            return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
          })
          .slice()
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      },
      active: () => state.notes.find((n) => n.id === selectedId()) ?? null,
    }),
    middleware: [persisted({ key: 'notes', storage, validate: isSaved })],
  },
);

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
