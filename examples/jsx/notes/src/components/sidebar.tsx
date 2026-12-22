import { For, Show } from '@brishstack/js';
import {
  activeTag,
  isActiveTag,
  isSelected,
  notesStore,
  query,
  setActiveTag,
  setQuery,
  setSelectedId,
} from '../state/notes.js';

export function Sidebar() {
  return (
    <aside class="sidebar" aria-label="Notes list">
      <div class="sidebar-top">
        <h1>Notes</h1>
        <button type="button" class="btn btn-primary" data-test="new-note" onClick={() => notesStore.create()}>
          New
        </button>
      </div>

      <input
        type="search"
        class="search-input"
        name="search"
        aria-label="Search notes"
        placeholder="Search notes..."
        value={query()}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />

      <Show when={notesStore.allTags().length > 0}>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would add default border and padding to a row of toggle chips */}
        <div class="tag-row" role="group" aria-label="Filter by tag">
          <button
            type="button"
            class="tag-chip"
            aria-pressed={String(activeTag() === null)}
            onClick={() => setActiveTag(null)}
          >
            All
          </button>
          <For each={notesStore.allTags()}>
            {(tag) => (
              <button
                type="button"
                class="tag-chip"
                aria-pressed={String(isActiveTag(tag))}
                onClick={() => setActiveTag(isActiveTag(tag) ? null : tag)}
              >
                #{tag}
              </button>
            )}
          </For>
        </div>
      </Show>

      <Show
        when={notesStore.visible().length > 0}
        fallback={
          <p class="note-item-meta" data-test="no-notes">
            No matching notes.
          </p>
        }
      >
        <ul class="note-list">
          <For each={notesStore.visible()}>
            {(note) => (
              <li>
                <button
                  type="button"
                  class="note-item"
                  aria-current={isSelected(note.id) ? 'true' : undefined}
                  onClick={() => setSelectedId(note.id)}
                >
                  <span class="note-item-title">
                    <span>{note.title || 'Untitled note'}</span>
                    <Show when={note.pinned}>
                      <span class="pin-mark">PIN</span>
                    </Show>
                  </span>
                  <span class="note-item-meta">{note.body || 'Empty note'}</span>
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </aside>
  );
}
