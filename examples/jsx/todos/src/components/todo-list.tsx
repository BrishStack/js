import { For, Show } from '@brishstack/js';
import type { Todo } from '../state.js';

export function TodoList(props: { todos: Todo[]; onToggle: (id: number) => void; onRemove: (id: number) => void }) {
  return (
    <>
      <ul>
        <For each={props.todos}>
          {(todo: Todo) => (
            <li class={todo.done ? 'done' : ''}>
              <label>
                <input type="checkbox" checked={todo.done} onChange={() => props.onToggle(todo.id)} />
                <span>{todo.text}</span>
              </label>
              <button type="button" onClick={() => props.onRemove(todo.id)}>
                Remove
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={props.todos.length === 0}>
        <p data-test="empty">Nothing here.</p>
      </Show>
    </>
  );
}
