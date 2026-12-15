import { For, Show } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { todos } from '../state/todos.js';
import { TodoItem } from './todo-item.js';

/** The todos the filter lets through, or a note when there are none. */
export function TodoList() {
  return html`
    <ul>${For(live({ each: todos.visible }, { children: (todo) => TodoItem({ todo }) }))}</ul>
    ${Show(
      live(
        { when: () => todos.visible().length === 0 },
        { children: () => html`<p data-test="empty">Nothing here.</p>` },
      ),
    )}
  `;
}
