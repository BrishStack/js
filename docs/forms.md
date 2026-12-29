# Forms

A field is an element of the browser, and it keeps its own text. So there are two ways: follow a field with a signal, or read all fields once, when the form is sent.

## Follow a field

Take this way when the page must react while someone types: a counter, a preview, a search.

```tsx live height=230
import { signal } from '@brishstack/js';

export default () => {
  const [note, setNote] = signal('');
  const left = () => 40 - note().length;

  return (
    <div class="grid gap-2">
      <label class="grid gap-1">
        Note for the shop
        <input class="input" value={note()} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      <p class="text-quiet">{left() >= 0 ? `${left()} letters left` : `${-left()} letters too many`}</p>
      <button class="btn" disabled={note() === ''} onClick={() => setNote('')}>
        Clear
      </button>
    </div>
  );
};
```

`onInput` runs at each letter. `onChange` runs when someone is done with the field: that is how the browser means it.

## Every kind of field

```tsx live height=300
import { For, signal } from '@brishstack/js';

const teas = ['Assam', 'Darjeeling', 'Sencha'];

export default () => {
  const [tea, setTea] = signal('Darjeeling');
  const [size, setSize] = signal('small');
  const [milk, setMilk] = signal(true);

  return (
    <div class="grid gap-3">
      <label class="grid gap-1">
        Tea
        <select class="select" value={tea()} onChange={(e) => setTea(e.currentTarget.value)}>
          <For each={teas}>{(name) => <option>{name}</option>}</For>
        </select>
      </label>
      <fieldset class="flex gap-4">
        <legend class="sr-only">Size</legend>
        <For each={['small', 'large']}>
          {(each) => (
            <label class="flex items-center gap-2">
              <input class="radio" type="radio" name="size" checked={size() === each} onChange={() => setSize(each)} />
              {each}
            </label>
          )}
        </For>
      </fieldset>
      <label class="flex items-center gap-2">
        <input class="checkbox" type="checkbox" checked={milk()} onChange={(e) => setMilk(e.currentTarget.checked)} />
        With milk
      </label>
      <p>
        A {size()} {tea()}
        {milk() ? ' with milk' : ''}.
      </p>
    </div>
  );
};
```

| Field | Give it | Read |
| --- | --- | --- |
| text, number, date, `textarea` | `value={…}` | `e.currentTarget.value` in `onInput` |
| `select` | `value={…}` | `e.currentTarget.value` in `onChange` |
| checkbox, radio | `checked={…}` | `e.currentTarget.checked` in `onChange` |
| file | nothing | `e.currentTarget.files` in `onChange` |

A value is always a text. For a number, write `Number(e.currentTarget.value)` or `e.currentTarget.valueAsNumber`.

## Read all at once

When nothing on the page depends on a field while it is typed, you need no signals for it. Give each field a `name`, and the browser collects them:

```tsx live height=290
import { Show, signal } from '@brishstack/js';

export default () => {
  const [problem, setProblem] = signal('');
  const [order, setOrder] = signal('');

  const send = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();

    setProblem(name ? '' : 'Write your name.');
    if (!name) return;
    setOrder(`${data.get('bags')} bags for ${name}`);
    form.reset();
  };

  return (
    <form class="grid gap-3" novalidate onSubmit={send}>
      <label class="grid gap-1">
        Name
        <input class="input" name="name" aria-invalid={problem() ? 'true' : undefined} aria-describedby="name-problem" />
      </label>
      <p id="name-problem" role="alert">
        {problem()}
      </p>
      <label class="grid gap-1">
        Bags
        <input class="input" name="bags" type="number" min="1" value="1" />
      </label>
      <button class="btn">Order</button>
      <Show when={order()}>{(text) => <p role="status">Ordered: {text()}</p>}</Show>
    </form>
  );
};
```

`event.preventDefault()` keeps the browser from loading the page again. Put `onSubmit` on the form and not `onClick` on the button: so Enter in a field works too.

## A field keeps what someone typed

`value={name()}` is written when `name()` changes. It does not lock the field. When someone types and you do not write the signal, the field shows the new text and the signal still has the old one.

So to change what is typed, such as to large letters, write the signal in `onInput`. When the result is the same as before, the signal does not change, and nothing is written. Then set the field yourself:

```tsx
import { signal } from '@brishstack/js';

export function Code() {
  const [code, setCode] = signal('');

  const digits = (event: InputEvent & { currentTarget: HTMLInputElement }) => {
    setCode(event.currentTarget.value.replace(/\D/g, ''));
    event.currentTarget.value = code();
  };

  return <input inputmode="numeric" aria-label="Code" value={code()} onInput={digits} />;
}
```

## The whole form

Saving, a server that is not there, the focus on the first problem: [a form from start to finish](https://docs.brishstack.com/guides/forms) has it all, with the fields of `@brishstack/ui`. For a list of fields, use [`Index`](lists.md#fields-and-plain-values).
