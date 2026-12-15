import { type Accessor, For } from '@brishstack/js';
import type { DevtoolsEntry } from '@brishstack/store/devtools';
import { tools } from '../state/cart.js';

/** What devtools logged, newest last, with a way back to each state. */
export function History() {
  return (
    <section class="history">
      <h2>History</h2>
      <ol>
        <For each={tools.history()}>
          {(entry: DevtoolsEntry, index: Accessor<number>) => (
            <li>
              <code>
                {entry.name}({entry.args.map((arg) => JSON.stringify(arg)).join(', ')})
              </code>
              <button type="button" onClick={() => tools.jump(index())}>
                Go back here
              </button>
            </li>
          )}
        </For>
      </ol>
    </section>
  );
}
