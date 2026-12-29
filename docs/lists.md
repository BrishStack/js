# Lists and conditions

A piece of the page that comes and goes, and a row for each thing in a list. Both have components of their own, from `@brishstack/js`.

## One or the other

`Show` shows its children while `when` is true, and the `fallback` otherwise:

```tsx live
import { Show, signal } from '@brishstack/js';

export default () => {
  const [open, setOpen] = signal(false);

  return (
    <div class="grid justify-items-center gap-3">
      <button class="btn" onClick={() => setOpen(!open())}>
        {open() ? 'Close' : 'Open'} the shop
      </button>
      <Show when={open()} fallback={<p>Closed. Come back at nine.</p>}>
        <p>Come in, the water is hot.</p>
      </Show>
    </div>
  );
};
```

Pass the value, `open()`, not the function `open`: a function always counts as true.

For a word or an attribute, a plain `? :` is enough, as in the button here.

### With the value in hand

When `when` is a thing that may be missing, a child function gets it. In there it is never missing, and TypeScript knows that:

```tsx
import { Show, signal } from '@brishstack/js';

export function Hello() {
  const [user] = signal<{ name: string } | null>(null);

  return (
    <Show when={user()} fallback={<a href="/sign-in">Sign in</a>}>
      {(someone) => <p>Hello, {someone().name}</p>}
    </Show>
  );
}
```

## One of many

`Switch` shows the first `Match` that is true:

```tsx live height=170
import { Match, Switch, signal } from '@brishstack/js';

export default () => {
  const [minutes, setMinutes] = signal(0);

  return (
    <div class="grid justify-items-center gap-3">
      <button class="btn" onClick={() => setMinutes((minutes() + 1) % 7)}>
        One more minute
      </button>
      <Switch fallback={<p>{minutes()} min: bitter.</p>}>
        <Match when={minutes() < 2}>
          <p>{minutes()} min: too weak.</p>
        </Match>
        <Match when={minutes() < 5}>
          <p>{minutes()} min: just right.</p>
        </Match>
      </Switch>
    </div>
  );
};
```

## A row for each

`For` draws one row for each thing in the list. Its `fallback` shows when the list is empty.

```tsx live height=290
import { For, signal } from '@brishstack/js';

let next = 3;

export default () => {
  const [teas, setTeas] = signal([
    { id: 1, name: 'Assam' },
    { id: 2, name: 'Sencha' },
  ]);

  return (
    <div class="grid gap-3">
      <ul class="grid gap-2">
        <For each={teas()} fallback={<li>All sold.</li>}>
          {(tea, index) => (
            <li class="flex items-center gap-3">
              {index() + 1}. {tea.name}
              <button class="btn" onClick={() => setTeas(teas().filter((t) => t !== tea))}>
                Sell
              </button>
            </li>
          )}
        </For>
      </ul>
      <button class="btn" onClick={() => setTeas([{ id: next, name: `Tea ${next++}` }, ...teas()])}>
        Add one on top
      </button>
    </div>
  );
};
```

Add one on top: the old rows stay as they are and move down. Only their number changes. That is why `index` is a function here, and `tea` is not: a row belongs to its thing, and the thing does not change.

`teas().map(…)` works too, but it makes every row anew at each change. What someone typed in a row, and the cursor, would be gone.

### When the things are new each time

`For` knows a row by the thing itself. Data from a server is new each time it arrives, even when it says the same. Tell `For` what makes a row the same one:

```tsx
import { For } from '@brishstack/js';

export const Teas = (props: { teas: { id: number; name: string }[] }) => (
  <ul>
    <For each={props.teas} key={(tea) => tea.id}>
      {(tea) => <li>{tea.name}</li>}
    </For>
  </ul>
);
```

A row with a `key` keeps the thing that it was made with. If a tea gets another name under the same `id`, the row shows the old one. When that can happen, keep the list in [the store](store.md): there a single name can change.

## Fields and plain values

In a list of texts or numbers, a change makes another thing. With `For` the row would be made anew at each letter, and the cursor would jump out of the field. `Index` ties a row to its place instead:

```tsx live height=230
import { Index, signal } from '@brishstack/js';

export default () => {
  const [guests, setGuests] = signal(['Ada', 'Grace']);
  const rename = (at: number, name: string) => setGuests(guests().map((old, i) => (i === at ? name : old)));

  return (
    <div class="grid gap-3">
      <Index each={guests()}>
        {(guest, index) => (
          <input
            class="input"
            aria-label={`Guest ${index + 1}`}
            value={guest()}
            onInput={(e) => rename(index, e.currentTarget.value)}
          />
        )}
      </Index>
      <p>Tea for {guests().join(' and ')}</p>
    </div>
  );
};
```

Here it is the other way round: `guest` is a function, and `index` is a number.

| | `For` | `Index` |
| --- | --- | --- |
| A row belongs to | the thing | the place |
| The item | `tea` | `guest()` |
| The index | `index()` | `index` |
| Take it for | objects, rows that move | texts, numbers, fields |

## Which one is chosen

In a long list, `chosen() === tea.id` in each row runs in all rows at each click. [`createSelector`](https://js.brishstack.com/docs/reference#createselector) runs only in the two that change:

```tsx
import { createSelector, For, signal } from '@brishstack/js';

export function Pick(props: { teas: { id: number; name: string }[] }) {
  const [chosen, setChosen] = signal(0);
  const isChosen = createSelector(chosen);

  return (
    <For each={props.teas}>
      {(tea) => (
        <button type="button" aria-pressed={isChosen(tea.id) ? 'true' : 'false'} onClick={() => setChosen(tea.id)}>
          {tea.name}
        </button>
      )}
    </For>
  );
}
```

## In `html` templates

Without JSX the same components take their values through `live`. [Elements and attributes](dom.md) shows how. For lists that come from a server, go on with [loading data](async.md).
