import { For } from '@brishstack/js';
import { type Filter, filters, isFilter, setFilter, todos } from '../state/todos.js';

/** How many are left, and the filter buttons. */
export function TodoFooter() {
  return (
    <>
      <p data-test="left">{todos.left()} left</p>
      <nav>
        <For each={filters}>
          {(name: Filter) => (
            <button type="button" aria-pressed={isFilter(name) ? 'true' : 'false'} onClick={() => setFilter(name)}>
              {name}
            </button>
          )}
        </For>
      </nav>
    </>
  );
}
