import { For } from '@brishstack/js';
import type { Filter } from '../state.js';

export function TodoFooter(props: {
  left: number;
  filters: Filter[];
  isFilter: (name: Filter) => boolean;
  onFilter: (name: Filter) => void;
}) {
  return (
    <>
      <p data-test="left">{props.left} left</p>
      <nav>
        <For each={props.filters}>
          {(name: Filter) => (
            <button
              type="button"
              aria-pressed={props.isFilter(name) ? 'true' : 'false'}
              onClick={() => props.onFilter(name)}
            >
              {name}
            </button>
          )}
        </For>
      </nav>
    </>
  );
}
