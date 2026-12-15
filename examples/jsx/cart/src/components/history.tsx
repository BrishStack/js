import { type Accessor, For } from '@brishstack/js';
import type { Devtools, DevtoolsEntry } from '@brishstack/store/devtools';

/** What devtools logged, newest last, with a way back to each state. */
export function History(props: { tools: Devtools }) {
  return (
    <section class="history">
      <h2>History</h2>
      <ol>
        <For each={props.tools.history()}>
          {(entry: DevtoolsEntry, index: Accessor<number>) => (
            <li>
              <code>
                {entry.name}({entry.args.map((arg) => JSON.stringify(arg)).join(', ')})
              </code>
              <button type="button" onClick={() => props.tools.jump(index())}>
                Go back here
              </button>
            </li>
          )}
        </For>
      </ol>
    </section>
  );
}
