import { Show } from '@brishstack/js';
import { notesStore, previewMode, setPreviewMode, wordCount } from '../state/notes.js';
import { Preview } from './preview.js';

export function Editor() {
  return (
    <section class="editor-area" aria-label="Note editor">
      <Show
        when={notesStore.active()}
        fallback={
          <div class="empty-state" data-test="empty-editor">
            Select a note or click <strong>New</strong> to start writing.
          </div>
        }
      >
        {(note) => (
          <>
            <header class="toolbar">
              <div class="toolbar-group">
                <button
                  type="button"
                  class="btn"
                  data-test="pin"
                  aria-pressed={String(note().pinned)}
                  onClick={() => notesStore.togglePin(note().id)}
                >
                  {note().pinned ? 'Pinned' : 'Pin'}
                </button>
                <button
                  type="button"
                  class="btn"
                  data-test="preview-toggle"
                  aria-pressed={String(previewMode())}
                  onClick={() => setPreviewMode((on) => !on)}
                >
                  Preview
                </button>
              </div>
              <div class="toolbar-group">
                <span class="status-bar" data-test="words">
                  {wordCount(note().body)} words
                </span>
                <button
                  type="button"
                  class="btn btn-danger"
                  data-test="delete"
                  onClick={() => notesStore.remove(note().id)}
                >
                  Delete
                </button>
              </div>
            </header>

            <div class="editor-pane">
              <input
                type="text"
                class="title-input"
                name="title"
                aria-label="Note title"
                placeholder="Note title"
                value={note().title}
                onInput={(event) => notesStore.updateTitle(note().id, event.currentTarget.value)}
              />
              <input
                type="text"
                class="tags-input"
                name="tags"
                aria-label="Tags"
                placeholder="Tags (comma separated)"
                value={note().tags.join(', ')}
                onChange={(event) => notesStore.updateTags(note().id, event.currentTarget.value)}
              />
              <Show
                when={previewMode()}
                fallback={
                  <textarea
                    class="body-input"
                    name="body"
                    aria-label="Note body"
                    placeholder="Write markdown (headings, - lists, > quotes, `code`, **bold**)..."
                    value={note().body}
                    onInput={(event) => notesStore.updateBody(note().id, event.currentTarget.value)}
                  />
                }
              >
                <Preview body={note().body} />
              </Show>
            </div>
          </>
        )}
      </Show>
    </section>
  );
}
