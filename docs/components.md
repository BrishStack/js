# Components and props

A component is a function that gives a piece of the page. You make one when a piece is used twice, or when it is easier to read with a name.

```tsx live
import { signal } from '@brishstack/js';

function Counter(props: { tea: string }) {
  const [cups, setCups] = signal(0);

  return (
    <button class="btn" onClick={() => setCups(cups() + 1)}>
      {props.tea}: {cups()}
    </button>
  );
}

export default () => (
  <div class="flex flex-wrap gap-3">
    <Counter tea="Assam" />
    <Counter tea="Sencha" />
  </div>
);
```

Each `<Counter>` has a number of its own. The name starts with a capital letter: that is how JSX tells a component from an element.

## It runs once

The function runs when the component comes to the page, and not again. What stands in its body is preparation. What should change stands in the JSX, in a `memo` or in an effect. [Thinking in signals](signals.md) says why.

So a `return` in an `if` is decided once, too. For a piece that comes and goes, use [`Show`](lists.md#one-or-the-other).

## Props

Props are what the parent gives. Read them where you use them, as `props.tea`:

```tsx live height=170
import { signal } from '@brishstack/js';

const Follows = (props: { tea: string }) => <p>Follows: {props.tea}</p>;
const Stays = ({ tea }: { tea: string }) => <p>Stays: {tea}</p>;

export default () => {
  const [tea, setTea] = signal('Assam');

  return (
    <div class="grid justify-items-center gap-2">
      <button class="btn" onClick={() => setTea(tea() === 'Assam' ? 'Sencha' : 'Assam')}>
        Another tea
      </button>
      <Follows tea={tea()} />
      <Stays tea={tea()} />
    </div>
  );
};
```

`props.tea` asks the parent each time. `{ tea }` in the brackets asks once, at the start.

The parent passes a value, `tea={tea()}`, not the function. The component then does not need to know that there is a signal behind it.

### Defaults and the rest

`mergeProps` gives defaults, and `splitProps` picks some props and leaves the rest. Both stay live.

```tsx
import { mergeProps, type Renderable, splitProps } from '@brishstack/js';

type Props = { size?: 'small' | 'large'; class?: string; title?: string; children?: Renderable };

export function Label(given: Props) {
  const props = mergeProps({ size: 'small' }, given);
  const [own, rest] = splitProps(props, ['size']);

  return <span data-size={own.size} {...rest} />;
}
```

## Telling the parent

Props go down. To tell the parent something, call a function that it gave. The value then lives in one place, with the parent:

```tsx live height=170
import { signal } from '@brishstack/js';

function Stepper(props: { value: number; onChange: (value: number) => void }) {
  return (
    <div class="flex gap-2">
      <button class="btn" aria-label="Less" onClick={() => props.onChange(props.value - 1)}>
        −
      </button>
      <button class="btn" aria-label="More" onClick={() => props.onChange(props.value + 1)}>
        +
      </button>
    </div>
  );
}

export default () => {
  const [cups, setCups] = signal(2);

  return (
    <div class="grid justify-items-center gap-3">
      <p>Cups: {cups()}</p>
      <Stepper value={cups()} onChange={setCups} />
    </div>
  );
};
```

When two components need the same value, keep it in the parent of both.

## Children

What stands between the tags arrives as `props.children`:

```tsx live
import type { Renderable } from '@brishstack/js';

function Card(props: { title: string; children?: Renderable }) {
  return (
    <section class="card">
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

export default () => (
  <Card title="Today">
    <p>Fresh Darjeeling, first flush.</p>
  </Card>
);
```

Write `{props.children}` in one place only: each time you read it, the children are made anew. A component that must look at its children takes [`children`](https://js.brishstack.com/docs/reference#children).

## Coming and going

`onMount` runs when the component is on the page. `onCleanup` runs when it leaves. Signals, memos and effects need no cleaning up: they end with the component.

```tsx live height=170
import { onCleanup, Show, signal } from '@brishstack/js';

function Timer() {
  const [seconds, setSeconds] = signal(0);

  const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
  onCleanup(() => clearInterval(timer));

  return <p>Steeping for {seconds()} s</p>;
}

export default () => {
  const [on, setOn] = signal(true);

  return (
    <div class="grid justify-items-center gap-3">
      <button class="btn" onClick={() => setOn(!on())}>
        {on() ? 'Pour' : 'Steep again'}
      </button>
      <Show when={on()} fallback={<p>Ready.</p>}>
        <Timer />
      </Show>
    </div>
  );
};
```

If the page is drawn on a server first, start the timer in `onMount`: it does not run there. A function that it returns runs when the component leaves, like one given to `onCleanup`.

## An element in your hands

`ref` gives you the element itself, to put the cursor in it or to measure it:

```tsx
import { onMount } from '@brishstack/js';

export function Search() {
  let field!: HTMLInputElement;
  onMount(() => field.focus());

  return <input ref={field} type="search" aria-label="Search" />;
}
```

## For everyone below

Some values are needed far down: the language, the user, the currency. Handing them through each component is tiring. [`createContext`](https://js.brishstack.com/docs/reference#createcontext) gives them to all below at once. For the state of a whole app, see [the store](store.md).

Next: [lists and conditions](lists.md).
