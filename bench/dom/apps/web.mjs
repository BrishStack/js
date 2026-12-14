// Ours through the raw `/web` helpers, the way a compiler would emit the JSX of apps/solid.mjs: the
// same shape as Solid's output (one template walked with firstChild/nextSibling, `insert` for the
// children, delegated handlers, a render effect that writes the class only when it changes).
import { render } from '../../../packages/web/dist/index.js';
import { batch, For, renderEffect, signal } from '../../../packages/core/dist/index.js';
import {
  addEventListener,
  className,
  createComponent,
  delegateEvents,
  insert,
  template,
} from '../../../packages/web/dist/index.js';

const rowTemplate = template(
  `<tr><td class=col-md-1></td><td class=col-md-4><a></a></td><td class=col-md-1><a><span class="glyphicon glyphicon-remove"aria-hidden=true></span></a></td><td class=col-md-6>`,
);
const bodyTemplate = template(`<tbody>`);

export const name = 'web';

export const lib = {
  signal: (value) => signal(value),
  write: (fn) => batch(fn),
};

export function app(table, { rows, selected, select, remove }) {
  return render(() => {
    const tbody = bodyTemplate();
    insert(
      tbody,
      createComponent(For, {
        get each() {
          return rows();
        },
        children: (row) => {
          const id = row.id;
          const tr = rowTemplate(),
            td1 = tr.firstChild,
            td2 = td1.nextSibling,
            a1 = td2.firstChild,
            td3 = td2.nextSibling,
            a2 = td3.firstChild;
          insert(td1, id);
          addEventListener(a1, 'click', () => select(id), true);
          insert(a1, () => row.label());
          addEventListener(a2, 'click', () => remove(id), true);
          let prev;
          renderEffect(() => {
            const value = selected() === id ? 'danger' : undefined;
            if (value !== prev) className(tr, (prev = value));
          });
          return tr;
        },
      }),
    );
    return tbody;
  }, table);
}

delegateEvents(['click']);
