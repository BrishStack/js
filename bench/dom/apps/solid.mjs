// SolidJS 2, written as its compiler emits JSX. Solid's own compiler, @solidjs/compiler 2.0.4 (the
// one @solidjs/vite-plugin 3 uses; `transform(code, { generate: 'dom' })`), compiled this component,
// and `app` below is that output, unchanged but for the names of the variables:
//
//   <tbody><For each={rows()}>{(row) => { const id = row.id;
//     return <tr class={selected() === id ? 'danger' : undefined}>
//       <td class="col-md-1">{id}</td>
//       <td class="col-md-4"><a onClick={() => select(id)}>{row.label()}</a></td>
//       <td class="col-md-1"><a onClick={() => remove(id)}><span class="glyphicon glyphicon-remove" aria-hidden="true" /></a></td>
//       <td class="col-md-6" />
//     </tr>; }}</For></tbody>
import { createComponent, flush, createSignal } from 'solid-js';
import { className, delegateEvents, effect, For, insert, readShallow, render, template } from '@solidjs/web';

const rowTemplate = template(
  `<tr><td class=col-md-1></td><td class=col-md-4><a></a></td><td class=col-md-1><a><span class="glyphicon glyphicon-remove"aria-hidden=true></span></a></td><td class=col-md-6>`,
);
const bodyTemplate = template(`<tbody>`);

export const name = 'solid';

export const lib = {
  signal: (value) => createSignal(value),
  // Solid 2 queues updates: `flush(fn)` runs the writes and then every pending update, so the DOM
  // is up to date when it returns (run.mjs checks this for every operation).
  write: (fn) => flush(fn),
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
          a1._$$click = () => select(id);
          insert(a1, () => {
            return row.label();
          });
          a2._$$click = () => remove(id);
          effect(
            () => readShallow(selected() === id ? 'danger' : undefined),
            (value, prev) => {
              className(tr, value, prev);
            },
          );
          return tr;
        },
      }),
    );
    return tbody;
  }, table);
}

delegateEvents(['click']);
