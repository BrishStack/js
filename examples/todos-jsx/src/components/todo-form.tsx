/** The field for a new todo. `onAdd` gets the trimmed text, never a blank one. */
export function TodoForm(props: { onAdd: (text: string) => void }) {
  const submit = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('text') as HTMLInputElement;
    const text = field.value.trim();
    if (!text) return;
    props.onAdd(text);
    field.value = '';
  };

  return (
    <form onSubmit={submit}>
      <input name="text" placeholder="What needs doing?" aria-label="New todo" autocomplete="off" />
      <button type="submit">Add</button>
    </form>
  );
}
