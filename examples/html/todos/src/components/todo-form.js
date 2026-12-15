import { html } from '@brishstack/web/html';
import { todos } from '../state/todos.js';

/** The field for a new todo. A blank one is not added. */
export function TodoForm() {
  const submit = (event) => {
    event.preventDefault();
    const field = event.currentTarget.elements.text;
    const text = field.value.trim();
    if (!text) return;
    todos.add(text);
    field.value = '';
  };

  return html`
    <form onSubmit=${submit}>
      <input name="text" placeholder="What needs doing?" aria-label="New todo" autocomplete="off" />
      <button>Add</button>
    </form>
  `;
}
