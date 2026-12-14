import { createSelector, effect, For, memo, Show, signal } from '@brishstack/js';
import { produce, store } from '@brishstack/store';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';

const KEY = 'todos';
const FILTERS = {
  All: () => true,
  Active: (todo) => !todo.done,
  Done: (todo) => todo.done,
};

/** What was saved, or an empty list: saved data may be damaged or from an older version. */
function load(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '[]');
    const valid = (todo) => typeof todo?.id === 'number' && typeof todo.text === 'string';
    return Array.isArray(saved) && saved.every(valid) ? saved : [];
  } catch {
    return [];
  }
}

function Todos(storage) {
  const [state, setState] = store({ todos: load(storage) });
  const [filter, setFilter] = signal('All');
  const isFilter = createSelector(filter);
  const visible = memo(() => state.todos.filter(FILTERS[filter()]));
  const left = memo(() => state.todos.filter(FILTERS.Active).length);
  // `stringify` reads every property, so any change saves.
  effect(() => storage.setItem(KEY, JSON.stringify(state.todos)));

  const add = (event) => {
    event.preventDefault();
    const field = event.currentTarget.elements.text;
    const text = field.value.trim();
    if (!text) return;
    setState(
      'todos',
      produce((todos) => {
        todos.push({ id: Math.max(0, ...todos.map((todo) => todo.id)) + 1, text, done: false });
      }),
    );
    field.value = '';
  };
  const toggle = (id) =>
    setState(
      'todos',
      (todo) => todo.id === id,
      'done',
      (done) => !done,
    );
  const remove = (id) => setState('todos', (todos) => todos.filter((todo) => todo.id !== id));

  const row = (todo) => html`
    <li class=${() => (todo.done ? 'done' : '')}>
      <label>
        <input type="checkbox" checked=${() => todo.done} onChange=${() => toggle(todo.id)} />
        <span>${() => todo.text}</span>
      </label>
      <button type="button" onClick=${() => remove(todo.id)}>Remove</button>
    </li>
  `;

  return html`
    <h1>Todos</h1>
    <form onSubmit=${add}>
      <input name="text" placeholder="What needs doing?" aria-label="New todo" autocomplete="off" />
      <button>Add</button>
    </form>
    <ul>${For(live({ each: visible }, { children: row }))}</ul>
    ${Show(live({ when: () => visible().length === 0 }, { children: () => html`<p data-test="empty">Nothing here.</p>` }))}
    <p data-test="left">${left} left</p>
    <nav>
      ${Object.keys(FILTERS).map(
        (name) => html`
          <button type="button" aria-pressed=${() => String(isFilter(name))} onClick=${() => setFilter(name)}>${name}</button>
        `,
      )}
    </nav>
  `;
}

/** Render the app into `root`, keeping its todos in `storage`. Returns a function that removes it. */
export function mount(root, storage) {
  return render(() => Todos(storage), root);
}
