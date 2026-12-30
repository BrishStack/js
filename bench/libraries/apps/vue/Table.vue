<script setup>
import { nextTick, ref, shallowRef, triggerRef } from 'vue';
import { makeRows, swapped } from '../rows.js';

// `shallowRef` and `v-memo` are what Vue's guide advises for long lists.
const rows = shallowRef([]);
const selected = ref(0);
const remove = (id) => {
  rows.value = rows.value.filter((row) => row.id !== id);
};

// Vue collects updates for later: `nextTick` waits until they are done.
const then = (work) => (at) => {
  work(at);
  return nextTick();
};
window.app = {
  create: then((count) => {
    rows.value = makeRows(count);
  }),
  append: then((count) => {
    rows.value = [...rows.value, ...makeRows(count)];
  }),
  update: then(() => {
    const all = rows.value;
    for (let at = 0; at < all.length; at += 10) all[at].label += ' !!!';
    triggerRef(rows);
  }),
  select: then((at) => {
    selected.value = rows.value[at].id;
  }),
  swap: then(() => {
    rows.value = swapped(rows.value);
  }),
  remove: then((at) => remove(rows.value[at].id)),
  clear: then(() => {
    rows.value = [];
  }),
};
</script>

<template>
  <table>
    <tbody>
      <tr
        v-for="row of rows"
        :key="row.id"
        v-memo="[row.label, row.id === selected]"
        :class="row.id === selected ? 'chosen' : undefined"
      >
        <td>{{ row.id }}</td>
        <td><button type="button" @click="selected = row.id">{{ row.label }}</button></td>
        <td><button type="button" @click="remove(row.id)">Remove</button></td>
      </tr>
    </tbody>
  </table>
</template>
