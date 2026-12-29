# Testing

Signals are plain functions, so most of an app can be tested without a page. Components need a few lines more.

## Set it up

```sh
npm install --save-dev vitest happy-dom
```

```ts vite.config.ts
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [brishstack()],
  test: { environment: 'happy-dom' },
});
```

Run the tests with `npx vitest`. `happy-dom` is a page without a browser. With the environment `node`, the compiler makes components for a [server](server.md), and a click does nothing.

## State

```ts test/basket.test.ts
import { memo, signal } from '@brishstack/js';
import { expect, test } from 'vitest';

test('the total follows the bags', () => {
  const [bags, setBags] = signal(2);
  const total = memo(() => bags() * 3);

  expect(total()).toBe(6);
  setBags(4);
  expect(total()).toBe(12);
});
```

There is nothing to wait for: after a write, all that depends on it is right.

## An effect

```ts test/effect.test.ts
import { effect, signal } from '@brishstack/js';
import { expect, test, vi } from 'vitest';

test('saves each new name, until it is stopped', () => {
  const save = vi.fn();
  const [name, setName] = signal('Ada');
  const stop = effect(() => void save(name()));

  setName('Grace');
  stop();
  setName('Alan');

  expect(save.mock.calls).toEqual([['Ada'], ['Grace']]);
});
```

## A component

Draw it, use it as a person does, and look at what it shows:

```tsx test/counter.test.tsx
import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';

function Counter(props: { tea: string }) {
  const [cups, setCups] = signal(0);
  return (
    <button type="button" onClick={() => setCups(cups() + 1)}>
      {props.tea}: {cups()}
    </button>
  );
}

let remove = () => {};
afterEach(() => remove());

test('counts the cups', () => {
  remove = render(() => <Counter tea="Assam" />, document.body);
  const button = document.querySelector('button')!;

  button.click();
  expect(button.textContent).toBe('Assam: 1');
});

test('follows a new name, and keeps its count', () => {
  const [tea, setTea] = signal('Assam');
  remove = render(() => <Counter tea={tea()} />, document.body);
  const button = document.querySelector('button')!;

  button.click();
  setTea('Sencha');
  expect(button.textContent).toBe('Sencha: 1');
});
```

- **`render` gives a function that takes the component away.** Call it after each test. It runs `onCleanup` too, so you can test that.
- **Draw it into the page.** Clicks are heard at the document, so a component outside of it does not hear them.
- **Use a signal for a prop that changes,** as in the second test. Drawing it again would make a new component.

To type into a field, set its value and send the event that the browser would send:

```ts
export function type(field: HTMLInputElement, text: string) {
  field.value = text;
  field.dispatchEvent(new InputEvent('input', { bubbles: true }));
}
```

## Data that takes time

Wait for what a person would wait for:

```tsx test/tea.test.tsx
import { resource, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
import { expect, test, vi } from 'vitest';

function Tea(props: { load: () => Promise<string> }) {
  const [tea] = resource(() => props.load());
  return (
    <Suspense fallback={<p>Loading</p>}>
      <p>{tea()}</p>
    </Suspense>
  );
}

test('shows the tea when it is there', async () => {
  const remove = render(() => <Tea load={async () => 'Assam'} />, document.body);

  expect(document.body.textContent).toBe('Loading');
  await vi.waitFor(() => expect(document.body.textContent).toBe('Assam'));
  remove();
});
```

Hand the loading function in as a prop. Then a test needs no server.

## In a real browser

`happy-dom` knows no sizes and no places. [Test your app](https://docs.brishstack.com/guides/testing#the-whole-app) shows the whole app in a real browser with Playwright.
