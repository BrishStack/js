# When the page does not change

You press, the value changes, and the page does not. It is nearly always one of these. Each has the wrong way, and the right one below it.

To see whether the value changes at all, put this next to your signal:

```ts
import { effect, signal } from '@brishstack/js';

const [cups] = signal(1);

effect(() => console.log('cups', cups()));
```

It writes at each change? Then the value is right, and the place that shows it does not listen: see 1 to 4. It writes nothing? See 5.

## 1. Worked out in a line of the component

A component runs once, and so does this line:

```tsx
import { signal } from '@brishstack/js';

export function Price() {
  const [cups] = signal(1);
  const wrong = cups() * 3;
  const right = () => cups() * 3;

  return <p>{wrong} stays. {right()} follows.</p>;
}
```

Make a function of it, or a `memo`.

## 2. Props taken apart

```tsx
const Wrong = ({ name }: { name: string }) => <p>{name}</p>;
const Right = (props: { name: string }) => <p>{props.name}</p>;
```

The same happens with `const { name } = props`. To pick some of them, use [`splitProps`](components.md#defaults-and-the-rest).

## 3. An early return

```tsx
import { Show } from '@brishstack/js';

function Wrong(props: { user: string }) {
  if (!props.user) return <p>Sign in</p>; // decided once
  return <p>Hello {props.user}</p>;
}

const Right = (props: { user: string }) => (
  <Show when={props.user} fallback={<p>Sign in</p>}>
    <p>Hello {props.user}</p>
  </Show>
);
```

## 4. Read after an `await`, or in a timer

An effect remembers what it reads until the first `await`. What comes later is not followed:

```ts
import { effect, signal } from '@brishstack/js';

const [page] = signal(1);

effect(async () => {
  await fetch('/ready');
  console.log(page()); // not followed
});

effect(async () => {
  const now = page(); // followed
  await fetch(`/teas?page=${now}`);
});
```

To load data, [`resource`](async.md) does this for you, and drops old answers.

## 5. The same array, changed inside

```ts
import { signal } from '@brishstack/js';

const [teas, setTeas] = signal(['Assam']);

// Wrong: it is still the same array, so nobody is told.
teas().push('Sencha');
setTeas(teas());

// Right: a new one.
setTeas([...teas(), 'Sencha']);
```

The same goes for objects: `setUser({ ...user(), name: 'Ada' })`. With many levels, take [the store](store.md).

## It changes too much

**The field loses the cursor, or a video starts again.** The element was made anew. A list with `.map()` does that, and so does `For` over texts and numbers. See [which list for what](lists.md#fields-and-plain-values).

**An effect never stops.** It writes what it reads. See [`Maximum update depth exceeded`](https://js.brishstack.com/docs/errors#maximum-update-depth-exceeded).

**An effect runs once for each write.** Two writes, two runs. Put them into [`batch`](https://js.brishstack.com/docs/reference#batch) to have one.

## The page is empty

Look at the console of the browser. [What a message means](https://js.brishstack.com/docs/errors) has every message, with the way out. The most usual one is `JSX was not compiled`: the [plugin](compiler.md#setting-up) is missing.
