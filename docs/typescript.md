# TypeScript

Everything here has types, and most of the time you write none: they come from your values. This page is for the places where you must.

## Set it up

```sh
npm install --save-dev @brishstack/tsconfig typescript
```

```json tsconfig.json
{
  "extends": "@brishstack/tsconfig",
  "compilerOptions": { "noEmit": true, "types": ["vite/client"] },
  "include": ["src"]
}
```

The [compiler](compiler.md) removes types and does not check them. Your editor does while you type, and `npx tsc` does for the whole project. Run it before each release.

## Signals

The type comes from the first value. Name it when the first value does not tell all:

```ts
import { signal } from '@brishstack/js';

interface Tea {
  id: number;
  name: string;
}

const [cups, setCups] = signal(1); // number
const [size, setSize] = signal<'small' | 'large'>('small');
const [teas, setTeas] = signal<Tea[]>([]);
const [chosen, setChosen] = signal<Tea | null>(null);
```

`signal<Tea[]>([])` is the one that people forget: an empty array alone does not say what will be in it.

To pass a signal on, `Accessor<Tea>` is the type of the reading function and `Setter<Tea>` that of the writing one. `() => Tea` works in place of the first.

## Props

Write them as you would for any function. `Renderable` is all that can be shown:

```tsx
import type { Renderable } from '@brishstack/js';

export function Card(props: { title: string; wide?: boolean; children?: Renderable }) {
  return (
    <section class={props.wide ? 'wide' : ''}>
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}
```

## Events

Inside of the element you need no type: `currentTarget` is known. For a function that stands alone, name the event and its element:

```tsx
export function Field() {
  const read = (event: InputEvent & { currentTarget: HTMLInputElement }) => console.log(event.currentTarget.value);

  return (
    <>
      <input aria-label="One" onInput={(event) => console.log(event.currentTarget.value)} />
      <input aria-label="Two" onInput={read} />
    </>
  );
}
```

Use `currentTarget`, the element that has the handler. `target` is what was hit, which can be another element inside of it.

## Elements

```tsx
import { onMount } from '@brishstack/js';

export function Search() {
  let field!: HTMLInputElement;
  onMount(() => field.focus());
  return <input ref={field} aria-label="Search" />;
}
```

The `!` tells TypeScript that `ref` fills the variable before you use it. That is true in `onMount`, in effects and in clicks.

## Values that may be missing

TypeScript cannot know that two calls of a signal give the same value. So this is refused, and rightly:

```tsx check=no
<Show when={user()}>
  <p>{user().name}</p> {/* user() may be null */}
</Show>
```

Take the value from the function child. There it is never missing:

```tsx
import { Show, signal } from '@brishstack/js';

export function Hello() {
  const [user] = signal<{ name: string } | null>(null);
  return <Show when={user()}>{(someone) => <p>{someone().name}</p>}</Show>;
}
```

In a function, call the signal once and keep the value: `const now = user(); if (now) …`.

## A component for any type

```tsx
import { For, type Renderable } from '@brishstack/js';

export function Rows<T>(props: { of: T[]; children: (item: T) => Renderable }) {
  return (
    <ul>
      <For each={props.of}>{(item) => <li>{props.children(item)}</li>}</For>
    </ul>
  );
}

export const Prices = () => <Rows of={[{ tea: 'Assam', price: 3 }]}>{(row) => <b>{row.price}</b>}</Rows>;
```

`row` is known here, without a word about it.

## All the types

[Every function](https://js.brishstack.com/docs/reference#types) ends with the list of types that you can import.
