import { For, Show } from '@brishstack/js';
import { type Todo, todos } from '../state/todos.js';

/** The todos the filter lets through, or a note when there are none. */
export function TodoList() {
  return (
    <>
      <ul>
        <For each={todos.visible()}>
          {(todo: Todo) => (
            <li class={todo.done ? 'done' : ''}>
              <label>
                <input type="checkbox" checked={todo.done} onChange={() => todos.toggle(todo.id)} />
                <span>{todo.text}</span>
              </label>
              <button type="button" onClick={() => todos.remove(todo.id)}>
                Remove
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={todos.visible().length === 0}>
        <p data-test="empty">Nothing here.</p>
      </Show>
    </>
  );
}
