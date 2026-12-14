// Ours, as a page without a build step writes it: `html` templates, `For` and `live`.
import { html, live } from '../../../packages/web/dist/html/index.js';
import { render } from '../../../packages/web/dist/index.js';
import { batch, For, signal } from '../../../packages/core/dist/index.js';

export const name = 'html';

export const lib = {
  signal: (value) => signal(value),
  // Our writes run their effects at once; `batch` runs them once, after all the writes.
  write: (fn) => batch(fn),
};

export function app(table, { rows, selected, select, remove }) {
  return render(
    () =>
      html`<tbody>${For(
        live(
          { each: rows },
          {
            children: (row) => {
              const id = row.id;
              return html`<tr class=${() => (selected() === id ? 'danger' : undefined)}><td class="col-md-1">${id}</td><td class="col-md-4"><a onClick=${() => select(id)}>${row.label}</a></td><td class="col-md-1"><a onClick=${() => remove(id)}><span class="glyphicon glyphicon-remove" aria-hidden="true"></span></a></td><td class="col-md-6"></td></tr>`;
            },
          },
        ),
      )}</tbody>`,
    table,
  );
}
