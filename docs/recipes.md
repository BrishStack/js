# Recipes

Short answers to "how do I …". Copy one and change it. Most are a function that you can use in any component: it uses signals and cleans up after itself.

## Wait until someone stops typing

```tsx live height=170
import { effect, onCleanup, signal } from '@brishstack/js';

function later<T>(value: () => T, ms: number) {
  const [late, setLate] = signal(value());
  effect(() => {
    const now = value();
    const timer = setTimeout(() => setLate(() => now), ms);
    onCleanup(() => clearTimeout(timer));
  });
  return late;
}

export default () => {
  const [words, setWords] = signal('');
  const search = later(words, 500);

  return (
    <div class="grid gap-2">
      <input class="input" aria-label="Search" placeholder="Search" onInput={(e) => setWords(e.currentTarget.value)} />
      <p>Searching for: {search() || '…'}</p>
    </div>
  );
};
```

At each letter the effect runs again, and `onCleanup` stops the timer of the last run. Only the last one gets to its end.

## Keep a value after a reload

```ts src/kept.ts
import { effect, signal } from '@brishstack/js';

export function kept(name: string, first: string) {
  const [value, setValue] = signal(localStorage.getItem(name) ?? first);
  effect(() => localStorage.setItem(name, value()));
  return [value, setValue] as const;
}
```

Use it like a signal: `const [tea, setTea] = kept('tea', 'Assam')`. For whole objects, and for browsers that refuse to save, there is [`persist`](store.md#saving-state-brishstackstorepersist).

## Listen to the window

```tsx live=frame height=200
import { onCleanup, onMount, signal } from '@brishstack/js';

function windowWidth() {
  const [width, setWidth] = signal(0);
  onMount(() => {
    const read = () => setWidth(innerWidth);
    read();
    addEventListener('resize', read);
    onCleanup(() => removeEventListener('resize', read));
  });
  return width;
}

export default () => {
  const width = windowWidth();
  return <p>This window is {width()} pixels wide.</p>;
};
```

Take the same pattern for `scroll`, `online`, `keydown` and all else that the window tells. To change only the look by width, CSS is enough.

## A shortcut on the keyboard

```tsx
import { onCleanup, onMount } from '@brishstack/js';

export function Search() {
  let field!: HTMLInputElement;

  onMount(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'k' || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      field.focus();
    };
    addEventListener('keydown', key);
    onCleanup(() => removeEventListener('keydown', key));
  });

  return <input ref={field} type="search" aria-label="Search" />;
}
```

## A dialog

The browser has one. It keeps the focus inside, and Escape closes it:

```tsx live
import { signal } from '@brishstack/js';

export default () => {
  const [bags, setBags] = signal(3);
  let box!: HTMLDialogElement;

  return (
    <div class="grid justify-items-center gap-3">
      <p>{bags()} bags in the basket</p>
      <button class="btn" disabled={bags() === 0} onClick={() => box.showModal()}>
        Empty the basket
      </button>
      <dialog ref={box} class="m-auto bg-transparent backdrop:bg-black/50" aria-labelledby="empty">
        <form method="dialog" class="card w-72 gap-5 p-5">
          <p id="empty">Take out all teas?</p>
          <div class="flex justify-end gap-2">
            <button class="btn">Keep them</button>
            <button class="btn" onClick={() => setBags(0)}>
              Take out
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
```

In a form with `method="dialog"`, each button closes the dialog. No server is asked.

Put classes that set `display`, such as `card`, `flex` or `grid`, on an element inside the dialog. On the dialog itself they would show it when it is closed.

## Classes and styles that change

```tsx live
import { signal } from '@brishstack/js';

export default () => {
  const [strong, setStrong] = signal(false);

  return (
    <button
      class="btn"
      classList={{ underline: strong() }}
      style={{ opacity: strong() ? 1 : 0.6 }}
      aria-pressed={strong() ? 'true' : 'false'}
      onClick={() => setStrong(!strong())}
    >
      Strong tea
    </button>
  );
};
```

`classList` turns single classes on and off beside a fixed `class`.

## Load when a value changes

```tsx live height=190
import { signal } from '@brishstack/js';
import { resource, Suspense } from '@brishstack/js/async';

// In place of a server.
const fetchTea = (id: number) =>
  new Promise<string>((done) => setTimeout(() => done(['Assam', 'Sencha', 'Oolong'][id % 3]!), 600));

export default () => {
  const [id, setId] = signal(0);
  const [tea] = resource(id, fetchTea);

  return (
    <div class="grid justify-items-center gap-3">
      <button class="btn" onClick={() => setId(id() + 1)}>
        Next tea
      </button>
      <Suspense fallback={<p>Loading …</p>}>
        <p style={{ opacity: tea.loading ? 0.5 : 1 }}>{tea()}</p>
      </Suspense>
    </div>
  );
};
```

## A component that is chosen while it runs

```tsx
import { Dynamic } from '@brishstack/web';

const Text = () => <p>A text</p>;
const Line = () => <hr />;
const kinds = { text: Text, line: Line };

export const Block = (props: { kind: keyof typeof kinds }) => <Dynamic component={kinds[props.kind]} />;
```

## Use a library that knows only the DOM

A map, a chart, an editor: give it an element, tell it of changes in an effect, and end it when the component leaves.

```tsx
import { effect, onCleanup, onMount } from '@brishstack/js';

/** Stands for any library of this kind. */
declare function createChart(place: HTMLElement): { show(values: number[]): void; destroy(): void };

export function Chart(props: { values: number[] }) {
  let place!: HTMLDivElement;

  onMount(() => {
    const chart = createChart(place);
    effect(() => chart.show(props.values));
    onCleanup(() => chart.destroy());
  });

  return <div ref={place} />;
}
```
