import { memo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { makeRows, swapped } from '../rows.js';

let now;
let set;
const choose = (id) => set((state) => ({ ...state, selected: id }));
const remove = (id) => set((state) => ({ ...state, rows: state.rows.filter((row) => row.id !== id) }));

// `memo`: a row that stayed the same is not drawn again.
const Row = memo(({ row, isChosen }) => (
  <tr className={isChosen ? 'chosen' : undefined}>
    <td>{row.id}</td>
    <td>
      <button type="button" onClick={() => choose(row.id)}>
        {row.label}
      </button>
    </td>
    <td>
      <button type="button" onClick={() => remove(row.id)}>
        Remove
      </button>
    </td>
  </tr>
));

function App() {
  const [state, setState] = useState({ rows: [], selected: 0 });
  now = state;
  set = setState;
  return (
    <table>
      <tbody>
        {state.rows.map((row) => (
          <Row key={row.id} row={row} isChosen={state.selected === row.id} />
        ))}
      </tbody>
    </table>
  );
}

createRoot(document.getElementById('app')).render(<App />);

// React collects updates for later: `flushSync` runs them now.
const rows = (change) => flushSync(() => set((state) => ({ ...state, rows: change(state.rows) })));
window.app = {
  create: (count) => {
    const made = makeRows(count);
    rows(() => made);
  },
  append: (count) => {
    const made = makeRows(count);
    rows((all) => [...all, ...made]);
  },
  update: () => rows((all) => all.map((row, at) => (at % 10 ? row : { ...row, label: `${row.label} !!!` }))),
  select: (at) => flushSync(() => choose(now.rows[at].id)),
  swap: () => rows(swapped),
  remove: (at) => flushSync(() => remove(now.rows[at].id)),
  clear: () => rows(() => []),
};
