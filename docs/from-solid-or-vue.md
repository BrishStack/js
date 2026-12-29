# Coming from Solid or Vue

Both have signals already, so little here is new. From React, there is [a page of its own](https://docs.brishstack.com/from-react).

## From Solid

The model is the same: components run once, props are live, and you call signals. Most of the work is other names. The left side has those of Solid 1. Solid 2 has changed some of them.

| Solid | Here |
| --- | --- |
| `createSignal(0)` | `signal(0)` |
| `createMemo(fn)` | `memo(fn)` |
| `createEffect(fn)` | `effect(fn)` |
| `createRenderEffect(fn)` | `renderEffect(fn)` |
| `createResource` | `resource`, from `@brishstack/js/async` |
| `Suspense`, `ErrorBoundary`, `lazy` | the same, from `@brishstack/js/async` |
| `createStore`, `produce`, `reconcile` | `store`, `produce`, `reconcile`, from `@brishstack/store` |
| `render`, `Portal`, `Dynamic` | the same, from `@brishstack/web` |
| `on`, `batch`, `untrack`, `splitProps`, `mergeProps`, `For`, `Index`, `Show`, `Switch` | the same, from `@brishstack/js` |

What is different:

- **A `memo` waits.** It is worked out when it is first read, not when it is made.
- **A write is done at once,** also in a click. Solid 2 waits. Two writes in one click run an effect twice. Put them into `batch` to have one run.
- **`onMount` may return a function,** which runs when the component leaves.
- **`For` takes a `key`** when your data is new each time. See [lists](lists.md#when-the-things-are-new-each-time).
- **A store merges only at the top.** `setState('shop', { name })` replaces the whole `shop`. Write `setState('shop', 'name', name)`.
- **No transitions yet.** `useTransition` and `startTransition` have no counterpart.

## From Vue

`ref`, `computed` and `watchEffect` have their counterparts. Two things are new: you call a signal in place of `.value`, and the page is written in JSX in place of a template.

The same counter in both:

```vue Counter.vue
<script setup>
import { computed, ref } from 'vue';
const props = defineProps(['tea']);
const cups = ref(1);
const water = computed(() => cups.value * 250);
</script>

<template>
  <button @click="cups++">{{ tea }}: {{ cups }}</button>
  <p v-if="cups > 3">That is {{ water }} ml.</p>
</template>
```

```tsx counter.tsx
import { memo, Show, signal } from '@brishstack/js';

export function Counter(props: { tea: string }) {
  const [cups, setCups] = signal(1);
  const water = memo(() => cups() * 250);

  return (
    <>
      <button type="button" onClick={() => setCups(cups() + 1)}>
        {props.tea}: {cups()}
      </button>
      <Show when={cups() > 3}>
        <p>That is {water()} ml.</p>
      </Show>
    </>
  );
}
```

| Vue | Here |
| --- | --- |
| `ref(0)`, `n.value` | `signal(0)`, `n()` |
| `n.value++` | `setN(n() + 1)` |
| `reactive({ … })` | [`store({ … })`](store.md) |
| `computed` | `memo` |
| `watchEffect` | `effect` |
| `watch(source, (now, before) => …)` | `watch(source, (now, before) => …)` |
| `onMounted`, `onUnmounted` | `onMount`, `onCleanup` |
| `v-if`, `v-else` | `<Show when={…} fallback={…}>` |
| `v-for` with a `:key` | `<For each={…}>`, mostly without a key |
| `v-model` | [`value` and `onInput`](forms.md#follow-a-field) |
| `:class="{ on: isOn }"` | `classList={{ on: isOn() }}` |
| `@click` | `onClick` |
| `defineEmits`, `emit('change')` | a function as a prop: `props.onChange()` |
| a slot, a slot with values | `props.children`, a function as a child |
| `provide`, `inject` | [`createContext`, `useContext`](sharing.md#in-a-context) |
| Pinia | [`defineStore`](store.md#actions-brishstackstoredefine) |
| `<Teleport>` | `<Portal>` |
| `<style scoped>` | classes, such as those of [css](https://css.brishstack.com) |

What trips people up:

- **An array is not watched inside.** `teas().push(…)` changes nothing on the page. Give a new array, or take the store. [More of this kind](not-updating.md)
- **Do not take props apart.** Vue 3.5 keeps them live when you do. Here it is `props.tea`, and not `const { tea } = props`.
- **Updates are not collected** until later. After `setCups(2)`, the page shows 2 already, so there is no `nextTick`.

## One screen first

Do not move a whole app at once. Take one screen that stands alone, write it here, and look at how it feels. The [examples](https://js.brishstack.com/docs/examples) have whole apps to compare with.
