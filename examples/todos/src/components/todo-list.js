import { For, Show } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { TodoItem } from './todo-item.js';

/** The rows for `todos` (an accessor), or a note when there are none. */
export function TodoList({ todos, onToggle, onRemove }) {
  return html`
    <ul>${For(live({ each: todos }, { children: (todo) => TodoItem({ todo, onToggle, onRemove }) }))}</ul>
    ${Show(live({ when: () => todos().length === 0 }, { children: () => html`<p data-test="empty">Nothing here.</p>` }))}
  `;
}
