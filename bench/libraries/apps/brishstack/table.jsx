import { batch, For, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { makeRows, swapped } from '../rows.js';

const [rows, setRows] = signal([]);
const [selected, setSelected] = signal(0);

const make = (count) =>
  makeRows(count).map(({ id, label }) => {
    const [text, setText] = signal(label);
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

window.app = {
  create: (count) => setRows(make(count)),
  append: (count) => setRows([...rows(), ...make(count)]),
  update: () =>
    batch(() => {
      const all = rows();
      for (let at = 0; at < all.length; at += 10) all[at].setLabel(`${all[at].label()} !!!`);
    }),
  select: (at) => setSelected(rows()[at].id),
  swap: () => setRows(swapped(rows())),
  remove: (at) => remove(rows()[at].id),
  clear: () => setRows([]),
};
