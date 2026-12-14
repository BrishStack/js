import { html } from '@brishstack/web/html';

/** One row. The functions in its slots keep it up to date without rebuilding it. */
export function TodoItem({ todo, onToggle, onRemove }) {
  return html`
    <li class=${() => (todo.done ? 'done' : '')}>
      <label>
        <input type="checkbox" checked=${() => todo.done} onChange=${() => onToggle(todo.id)} />
        <span>${() => todo.text}</span>
      </label>
      <button type="button" onClick=${() => onRemove(todo.id)}>Remove</button>
    </li>
  `;
}
