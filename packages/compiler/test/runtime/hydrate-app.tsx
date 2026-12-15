// biome-ignore-all lint/a11y: elements to compile, not to be used.
// Compiled twice by the tests: for the browser, and for the server when imported with `?server`.
import { createContext, For, Show, signal, useContext } from '@brishstack/js';
import { resource, Suspense } from '@brishstack/js/async';
import { Dynamic, Portal } from '@brishstack/web';

const Theme = createContext('light');

function Item(props: { label: string }) {
  return (
    <li class={useContext(Theme)}>
      <b>{props.label}</b> item
    </li>
  );
}

export function App(props: { name: string; items: string[]; start?: number }) {
  const [n, setN] = signal(props.start ?? 1);
  const attrs = { id: 'spread', title: 'from a spread' };
  return (
    <Theme.Provider value="dark">
      <main class="app">
        <h1>
          Hello {props.name}, you have {props.items.length} items!
        </h1>
        <button type="button" onClick={() => setN(n() + 1)}>
          {n()}
        </button>
        <ul>
          <For each={props.items}>{(item) => <Item label={item} />}</For>
        </ul>
        <Show when={n() > 1} fallback={<p>one</p>}>
          <p>more</p>
        </Show>
        <Portal>
          <p class="away">portal</p>
        </Portal>
        <Dynamic component="aside">
          <em>{props.name}</em>
        </Dynamic>
        <input name="field" />
        <textarea value={props.name} />
        <div innerHTML={`<i>${props.items.length}</i>`} />
        <section {...attrs}>
          <span>{n() * 10}</span>
        </section>
      </main>
    </Theme.Provider>
  );
}

/** A profile that waits for its user: sent with the page when `key` is given. */
export function Profile(props: { load: () => Promise<{ name: string }>; key?: string }) {
  const [user] = resource(props.load, props.key ? { key: props.key } : {});
  return (
    <Suspense fallback={<p>loading</p>}>
      <h2>{user()?.name}</h2>
    </Suspense>
  );
}

/** A list that arrives later: on the server its rows are made in a later pass than the fallback. */
export function Feed(props: { load: () => Promise<string[]> }) {
  const [rows] = resource(props.load, { key: 'feed' });
  return (
    <section>
      <Suspense fallback={<p>loading</p>}>
        <For each={rows()} fallback={<p>empty</p>}>
          {(row) => <article>{row}</article>}
        </For>
      </Suspense>
      <footer>end</footer>
    </section>
  );
}
