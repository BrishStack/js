import { render } from '@brishstack/web';
import { TodoFooter } from './components/todo-footer.js';
import { TodoForm } from './components/todo-form.js';
import { TodoList } from './components/todo-list.js';

function App() {
  return (
    <>
      <h1>Todos</h1>
      <TodoForm />
      <TodoList />
      <TodoFooter />
    </>
  );
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
