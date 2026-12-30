<script>
import { flushSync } from 'svelte';
import { makeRows, swapped } from '../rows.js';

class Row {
  label = $state.raw('');
  constructor({ id, label }) {
    this.id = id;
    this.label = label;
  }
}
const make = (count) => makeRows(count).map((row) => new Row(row));

let rows = $state.raw([]);
let selected = $state(0);
const remove = (id) => {
  rows = rows.filter((row) => row.id !== id);
};

// Svelte collects updates for later: `flushSync` runs them now.
const now = (work) => (at) => flushSync(() => work(at));
window.app = {
  create: now((count) => {
    rows = make(count);
  }),
  append: now((count) => {
    rows = [...rows, ...make(count)];
  }),
  update: now(() => {
    for (let at = 0; at < rows.length; at += 10) rows[at].label += ' !!!';
  }),
  select: now((at) => {
    selected = rows[at].id;
  }),
  swap: now(() => {
    rows = swapped(rows);
  }),
  remove: now((at) => remove(rows[at].id)),
  clear: now(() => {
    rows = [];
  }),
};
</script>

<table>
  <tbody>
    {#each rows as row (row.id)}
      <tr class={selected === row.id ? 'chosen' : undefined}>
        <td>{row.id}</td>
        <td><button type="button" onclick={() => (selected = row.id)}>{row.label}</button></td>
        <td><button type="button" onclick={() => remove(row.id)}>Remove</button></td>
      </tr>
    {/each}
  </tbody>
</table>
