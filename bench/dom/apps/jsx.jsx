// biome-ignore-all lint/a11y: the same markup as apps/solid.mjs, to be measured, not used.
// Ours as an app writes it: JSX, compiled by @brishstack/compiler (gated). The same rows as
// apps/solid.mjs, which is what Solid's compiler makes of the same JSX.
import { batch, For, signal } from '@brishstack/js';
import { render } from '@brishstack/web';

export const name = 'jsx';

export const lib = {
  signal: (value) => signal(value),
  write: (fn) => batch(fn),
};

export function app(table, { rows, selected, select, remove }) {
  return render(
    () => (
      <tbody>
        <For each={rows()}>
          {(row) => {
            const id = row.id;
            return (
              <tr class={selected() === id ? 'danger' : undefined}>
                <td class="col-md-1">{id}</td>
                <td class="col-md-4">
                  <a onClick={() => select(id)}>{row.label()}</a>
                </td>
                <td class="col-md-1">
                  <a onClick={() => remove(id)}>
                    <span class="glyphicon glyphicon-remove" aria-hidden="true" />
                  </a>
                </td>
                <td class="col-md-6" />
              </tr>
            );
          }}
        </For>
      </tbody>
    ),
    table,
  );
}
