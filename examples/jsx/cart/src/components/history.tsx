import { type Accessor, For } from '@brishstack/js';
import type { DevtoolsEntry } from '@brishstack/store/devtools';
import { tools } from '../state/cart.js';

/** What devtools logged, newest last, with a way back to each state. */
export function History() {
  return (
    <section class="history card bg-white border border-stone-200 rounded-xl shadow-sm p-5 grid gap-3">
      <h2 class="text-base font-bold text-stone-900">History</h2>
      <ol class="grid gap-2 list-decimal list-inside">
        <For each={tools.history()}>
          {(entry: DevtoolsEntry, index: Accessor<number>) => (
            <li class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-sm">
              <code class="font-mono text-xs text-stone-700">
                {entry.name}({entry.args.map((arg) => JSON.stringify(arg)).join(', ')})
              </code>
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => tools.jump(index())}>
                Go back here
              </button>
            </li>
          )}
        </For>
      </ol>
    </section>
  );
}
