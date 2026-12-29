# Signals and components

`@brishstack/js` shows data that changes. You keep a value in a signal, call it where you need it, and only the places that read it are updated.

```tsx live
import { memo, signal } from '@brishstack/js';

export default () => {
  const [cups, setCups] = signal(1);
  const water = memo(() => cups() * 250);

  return (
    <div class="flex flex-col items-center gap-3">
      <p>
        {cups()} {cups() === 1 ? 'cup needs' : 'cups need'} {water()} ml of water.
      </p>
      <button class="btn" onClick={() => setCups(cups() + 1)}>
        One more cup
      </button>
    </div>
  );
};
```

Nothing is installed yet? [Start](start.md) goes from an empty folder to an app that runs. Do you want to write code right away? Take the [tutorial](https://js.brishstack.com/tutorial).

## Which package

| Package | For |
| --- | --- |
| `@brishstack/signals` | signals, memos and effects, without any page |
| `@brishstack/js` | the same, and components, lists and conditions |
| `@brishstack/web` | drawing it in the browser, and on [a server](server.md) |
| `@brishstack/compiler` | [JSX](compiler.md), while you build |
| `@brishstack/store` | [state for a whole app](store.md) |

None of them is on npm yet. The [README](../README.md#development) says how to build them from this repository.

## Signals, memos and effects

```ts
import { effect, memo, signal } from '@brishstack/js';

const [count, setCount] = signal(1);
const double = memo(() => count() * 2);

const stop = effect(() => console.log(double())); // writes 2
setCount(2); // writes 4
setCount((n) => n + 1); // writes 6
stop();
```

- `signal` gives a function that reads and one that writes. A function given to the second gets the old value. To store a function, write `setView(() => view)`.
- `memo` keeps a value that is worked out from others. It is worked out again only when one of those has changed.
- `effect` runs a function, and runs it again when what it read has changed. Use it for what is outside the page's markup: a title, a timer, a request.

In an effect, `onCleanup` undoes what the last run did:

```ts
import { effect, onCleanup, signal } from '@brishstack/js';

const [seconds, setSeconds] = signal(1);

const stop = effect(() => {
  const timer = setInterval(() => console.log('tick'), seconds() * 1000);
  onCleanup(() => clearInterval(timer));
});

setSeconds(5); // the old timer is gone
stop(); // so is the new one
```

Effects and memos made in a component end by themselves when it leaves the page.

## Components

A component is a function that gives what to show. It runs once. After that only the places that call a signal change.

```tsx
import { For, Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';

function Teas(props: { title: string }) {
  const [teas, setTeas] = signal(['Assam', 'Darjeeling']);
  return (
    <section>
      <h2>{props.title}</h2>
      <Show when={teas().length > 0} fallback={<p>All sold.</p>}>
        <ul>
          <For each={teas()}>{(tea) => <li>{tea}</li>}</For>
        </ul>
      </Show>
      <button type="button" onClick={() => setTeas(teas().slice(1))}>Sell one</button>
    </section>
  );
}

render(() => <Teas title="Teas" />, document.body);
```

Read props where you use them, as `props.title`. Taking them apart at the top reads them once.

JSX needs [the compiler](compiler.md). Without a build step, write the same with [`html` templates](dom.md).

Every function, with its rules, is in the [README](../README.md#reactive-core).
