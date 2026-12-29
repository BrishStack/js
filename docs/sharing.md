# Sharing state

A signal is not tied to a component. That makes sharing simple. Take the first of these that is enough.

| Who needs it | Where to keep it |
| --- | --- |
| one component | in it |
| a few that are near | in the parent of them all, [handed down as props](components.md#telling-the-parent) |
| any place in the app | in a file of its own |
| all below one component, each time another value | in a context |
| much data, with levels | in [the store](store.md) |

## In a file of its own

Make the signal outside of any component, and import it where you need it:

```ts src/basket.ts
import { memo, signal } from '@brishstack/js';

const [bags, setBags] = signal(0);

export { bags };
export const isEmpty = memo(() => bags() === 0);
export const add = () => setBags(bags() + 1);
export const clear = () => setBags(0);
```

```tsx src/header.tsx check=no
import { Show } from '@brishstack/js';
import { bags, clear, isEmpty } from './basket.js';

export const Header = () => (
  <Show when={!isEmpty()} fallback={<p>Your basket is empty.</p>}>
    <button type="button" onClick={clear}>Empty the basket ({bags()})</button>
  </Show>
);
```

Export the functions that change it, such as `add`, and not `setBags`. Then all changes stand in one file, and you find a mistake fast.

> [!WARNING]
> On a server one file serves all visitors, and so do its signals. What belongs to one visitor goes into a context.

## In a context

A context hands a value to all components below, without a prop at each step. Below a second provider the value is another one:

```tsx live height=230
import { createContext, type Renderable, signal, useContext } from '@brishstack/js';

const Table = createContext({ name: 'no table', cups: (): number => 0, order: () => {} });

function TableOf(props: { name: string; children?: Renderable }) {
  const [cups, setCups] = signal(0);
  return (
    <Table.Provider value={{ name: props.name, cups, order: () => setCups(cups() + 1) }}>{props.children}</Table.Provider>
  );
}

function OrderButton() {
  const table = useContext(Table);
  return (
    <button class="btn" onClick={table.order}>
      {table.name}: {table.cups()} cups
    </button>
  );
}

export default () => (
  <div class="flex flex-wrap gap-3">
    <TableOf name="Window">
      <OrderButton />
    </TableOf>
    <TableOf name="Garden">
      <OrderButton />
    </TableOf>
  </div>
);
```

- **Put the signal into it, not its value.** `cups` stays live; `cups()` would be the number of the first moment.
- **Read it at the top of the component.** In a click or after an `await` it is too late: there you get the first value, the one from `createContext`.
- What you give to `createContext` counts where there is no provider.

## In the address

A filter, a page number, a search: what someone may want to send to a friend belongs in the address. [The router](https://router.brishstack.com/docs/routes#query-values) reads and writes it for you.
