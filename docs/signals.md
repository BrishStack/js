# Thinking in signals

A page shows values, and the values change. With signals you say once how things hang together. After that you only change values, and the page follows.

This guide is about how to think. [Signals and components](index.md) shows the functions first.

## A signal is a function

```tsx live
import { signal } from '@brishstack/js';

export default () => {
  const [cups, setCups] = signal(1);

  return (
    <div class="flex items-center gap-3">
      <button class="btn" onClick={() => setCups(cups() + 1)}>
        Pour
      </button>
      <p>Cups: {cups()}</p>
    </div>
  );
};
```

`cups` is a function. `cups()` is the value now. The call is what connects: the place that calls `cups()` runs again when the number changes. Here that is one piece of text. The button and the function around them do not run again.

## Who listens

A call is remembered in three places:

- in JSX, as in `{cups()}` or `disabled={cups() === 0}`
- in a `memo`
- in an `effect`

Everywhere else it reads the value once. That is right in a click, where you want the value of this moment. In a line of a component it is mostly a mistake:

```tsx
import { signal } from '@brishstack/js';

export function Order() {
  const [cups] = signal(1);
  const wrong = cups() * 3; // worked out once
  const right = () => cups() * 3; // worked out where it is called

  return (
    <p>
      {wrong} stays, {right()} follows.
    </p>
  );
}
```

A plain function is enough to pass a call on. When JSX calls `right()`, it calls `cups()` too, and so it listens to it.

## Keep little, work out the rest

Keep in a signal only what nothing else can tell you. What follows from it is a function or a `memo`.

```tsx live height=243
import { memo, signal } from '@brishstack/js';

export default () => {
  const [cups, setCups] = signal(2);
  const [price, setPrice] = signal(3);
  const total = memo(() => cups() * price());

  return (
    <div class="grid gap-3">
      <label class="grid gap-1">
        Cups
        <input class="input" type="number" min="0" value={cups()} onInput={(e) => setCups(+e.currentTarget.value)} />
      </label>
      <label class="grid gap-1">
        Price of one
        <input class="input" type="number" min="0" value={price()} onInput={(e) => setPrice(+e.currentTarget.value)} />
      </label>
      <p>Together: {total()}</p>
    </div>
  );
};
```

If `total` were a signal too, each change of the cups or the price would have to remember to write it. One day one of them forgets.

Function or `memo`? A function works each time it is called. A `memo` keeps the result until something it read changes. Take the function for something small, and the `memo` when the work is slow or many places read it.

## An effect is for the outside

An effect does something that is not markup: it sets the title of the window, starts a timer, or saves.

```ts
import { effect, signal } from '@brishstack/js';

const [cups, setCups] = signal(1);

effect(() => {
  document.title = `${cups()} cups`;
});

setCups(2); // the title is "2 cups"
```

Do not use an effect to write one signal from another. That is a `memo`:

```ts
import { effect, memo, signal } from '@brishstack/js';

const [cups] = signal(1);

// A detour: a second value, and a moment when it is old.
const [water, setWater] = signal(0);
effect(() => setWater(cups() * 250));

// The same, and always right.
const better = memo(() => cups() * 250);
```

## What it listens to can change

A `memo` or an effect listens to what it read the last time, not to all that stands in it:

```ts
import { effect, signal } from '@brishstack/js';

const [open, setOpen] = signal(false);
const [guests, setGuests] = signal(3);

effect(() => console.log(open() ? `${guests()} guests` : 'closed')); // writes "closed"

setGuests(4); // writes nothing: guests() was not read
setOpen(true); // writes "4 guests"
setGuests(5); // writes "5 guests"
```

There is no list of dependencies to keep. Two things to know:

- **After an `await` nothing is remembered.** Read the signals before it. To load data, take [`resource`](async.md).
- **To read without listening,** use `untrack(guests)`.

## Give a new value

A signal tells the others when it gets another value. An array that you change in place is still the same array, so nobody hears of it:

```ts
import { signal } from '@brishstack/js';

const [teas, setTeas] = signal(['Assam']);

teas().push('Sencha'); // changes the array, and nothing on the page
setTeas([...teas(), 'Sencha']); // a new array: the page follows
```

For data with many levels, copying gets tiring. That is what [the store](store.md) is for.

## In short

1. Keep in signals only what you cannot work out.
2. Work out the rest in a function or a `memo`.
3. Use an effect for what is outside the page.
4. Call the signal in the place that should change.

Next: [components and props](components.md).
