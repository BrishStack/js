import { todos } from '../state/todos.js';

/** The field for a new todo. A blank one is not added. */
export function TodoForm() {
  const submit = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('text') as HTMLInputElement;
    const text = field.value.trim();
    if (!text) return;
    todos.add(text);
    field.value = '';
  };

  return (
    <form onSubmit={submit}>
      <input name="text" placeholder="What needs doing?" aria-label="New todo" autocomplete="off" />
      <button type="submit">Add</button>
    </form>
  );
}
