import { render } from '@solidjs/web';
import { createSignal, flush, For } from 'solid-js';
import { makeRows, swapped } from '../rows.js';

const [rows, setRows] = createSignal([]);
const [selected, setSelected] = createSignal(0);

const make = (count) =>
  makeRows(count).map(({ id, label }) => {
    const [text, setText] = createSignal(label);
    return { id, label: text, setLabel: setText };
  });
const remove = (id) => setRows(rows().filter((row) => row.id !== id));

render(
  () => (
    <table>
      <tbody>
        <For each={rows()}>
          {({ id, label }) => (
            <tr class={selected() === id ? 'chosen' : undefined}>
              <td>{id}</td>
              <td>
                <button type="button" onClick={() => setSelected(id)}>
                  {label()}
                </button>
              </td>
              <td>
                <button type="button" onClick={() => remove(id)}>
                  Remove
                </button>
              </td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  ),
  document.getElementById('app'),
);

// Solid collects updates for later: `flush` runs them now.
window.app = {
  create: (count) => flush(() => setRows(make(count))),
  append: (count) => flush(() => setRows([...rows(), ...make(count)])),
  update: () =>
    flush(() => {
      const all = rows();
      for (let at = 0; at < all.length; at += 10) all[at].setLabel(`${all[at].label()} !!!`);
    }),
  select: (at) => flush(() => setSelected(rows()[at].id)),
  swap: () => flush(() => setRows(swapped(rows()))),
  remove: (at) => flush(() => remove(rows()[at].id)),
  clear: () => flush(() => setRows([])),
};
