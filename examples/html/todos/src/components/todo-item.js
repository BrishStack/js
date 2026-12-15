import { html } from '@brishstack/web/html';
import { todos } from '../state/todos.js';

/** One row. The functions in its slots keep it up to date without rebuilding it. */
export function TodoItem({ todo }) {
  return html`
    <li class=${() => (todo.done ? 'done' : '')}>
      <label>
        <input type="checkbox" checked=${() => todo.done} onChange=${() => todos.toggle(todo.id)} />
        <span>${() => todo.text}</span>
      </label>
      <button type="button" onClick=${() => todos.remove(todo.id)}>Remove</button>
    </li>
  `;
}
