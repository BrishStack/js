import { html } from '@brishstack/web/html';

/** The field for a new todo. `onAdd` gets the trimmed text, never a blank one. */
export function TodoForm({ onAdd }) {
  const submit = (event) => {
    event.preventDefault();
    const field = event.currentTarget.elements.text;
    const text = field.value.trim();
    if (!text) return;
    onAdd(text);
    field.value = '';
  };

  return html`
    <form onSubmit=${submit}>
      <input name="text" placeholder="What needs doing?" aria-label="New todo" autocomplete="off" />
      <button>Add</button>
    </form>
  `;
}
