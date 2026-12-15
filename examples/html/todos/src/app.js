import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';
import { TodoFooter } from './components/todo-footer.js';
import { TodoForm } from './components/todo-form.js';
import { TodoList } from './components/todo-list.js';
import { createTodos } from './state/todos.js';

/** Put the state and the components together; nothing else happens here. */
function App(storage) {
  const todos = createTodos(storage);
  return html`
    <h1>Todos</h1>
    ${TodoForm({ onAdd: todos.add })}
    ${TodoList({ todos: todos.visible, onToggle: todos.toggle, onRemove: todos.remove })}
    ${TodoFooter({ left: todos.left, filters: todos.filters, isFilter: todos.isFilter, onFilter: todos.setFilter })}
  `;
}

/** Render the app into `root`, keeping its todos in `storage`. Returns a function that removes it. */
export function mount(root, storage) {
  return render(() => App(storage), root);
}
