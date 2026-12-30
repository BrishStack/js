// biome-ignore-all lint/a11y: elements to compile, not to be used.
// Compiled twice by the tests: for the browser, and for the server when imported with `?server`.
import { createContext, For, Show, signal, useContext } from '@brishstack/js';
import { resource, Suspense } from '@brishstack/js/async';
import { Dynamic, Portal, type Renderable } from '@brishstack/web';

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

/** A `Show` and a list with elements after them that nothing is around. */
export function Mixed(props: { on: boolean; items: string[]; name?: string }) {
  const last = <b id="last">last</b>;
  return (
    <>
      <Show when={props.on}>
        <a id="first" title="first" href="/first">
          x
        </a>
      </Show>
      <a id="second" lang="en">
        x
      </a>
      <For each={props.items}>{(item) => <input name={item} class="row" />}</For>
      <p>
        Hello {props.name}. <input name="note" />
      </p>
      <main>
        Hello {props.name} <textarea name="long" />
        <select name="kind" value="b">
          <For each={['a', 'b', 'c']}>
            {(kind) => (
              <option value={kind} selected={kind === 'b'}>
                {kind}
              </option>
            )}
          </For>
        </select>
        <input name="agree" type="checkbox" />
        <input name="size" type="radio" value="s" checked />
        <input name="size" type="radio" value="m" />
        <input name="file" type="file" />
        <input name="range" type="range" />
      </main>
      {last}
    </>
  );
}

export function Opened() {
  return (
    <>
      <details>
        <summary>More</summary>
      </details>
      {/* @ts-expect-error: an element of someone else. */}
      <x-own />
    </>
  );
}

/** What a page is made of, for the random test. */
export type Part =
  | { kind: 'text'; text: string }
  | {
      kind: 'wrap' | 'tag' | 'mixed' | 'spread' | 'frame' | 'fragment' | 'list' | 'wait' | 'bare' | 'scope';
      id: string;
      parts: Part[];
    }
  | { kind: 'show'; id: string; on: boolean; parts: Part[]; other: Part[] }
  | { kind: 'field'; id: string; title: string | undefined }
  | { kind: 'leaf'; id: string; title: string | undefined }
  | { kind: 'tagField'; id: string; title: string | undefined }
  | { kind: 'held'; id: string; title: string | undefined };

function Frame(props: { id: string; children: Renderable }) {
  return (
    <>
      {props.children}
      <i id={`${props.id}-end`}>x</i>
    </>
  );
}

type Load = (id: string) => Promise<string>;

export function Parts(props: { parts: Part[]; load?: Load | undefined }): Renderable {
  return <For each={props.parts}>{(part) => <One part={part} load={props.load} />}</For>;
}

function One(props: { part: Part; load?: Load | undefined }): Renderable {
  const part = props.part;
  const load = props.load;
  if (part.kind === 'text') return part.text;
  if (part.kind === 'field') return <input id={part.id} name={part.id} title={part.title} />;
  if (part.kind === 'tagField') return <Dynamic component="input" id={part.id} name={part.id} title={part.title} />;
  if (part.kind === 'leaf')
    return (
      <i id={part.id} title={part.title} class={part.title} classList={{ on: !!part.title }}>
        x
      </i>
    );
  if (part.kind === 'held') {
    const held = <i id={part.id}>x</i>;
    return (
      <p id={`${part.id}-p`} style={part.title ? { color: 'red' } : undefined}>
        <i title="fixed">x</i>
        {held}
      </p>
    );
  }
  if (part.kind === 'show')
    return (
      <>
        <Show when={part.on} fallback={<Parts parts={part.other} load={load} />}>
          <Parts parts={part.parts} load={load} />
        </Show>
        <i id={part.id} lang="en">
          x
        </i>
      </>
    );
  if (part.kind === 'wrap')
    return (
      <div id={part.id}>
        <Parts parts={part.parts} load={load} />
      </div>
    );
  if (part.kind === 'tag')
    return (
      <Dynamic component="div" id={part.id} class="made">
        <Parts parts={part.parts} load={load} />
      </Dynamic>
    );
  if (part.kind === 'spread')
    return (
      <div {...{ id: part.id, title: part.parts.length ? 'some' : undefined }} class="fixed">
        <Parts parts={part.parts} load={load} />
      </div>
    );
  if (part.kind === 'mixed')
    return (
      <section id={part.id}>
        before <Parts parts={part.parts} load={load} />
        <b>between</b> {part.id}
        <input name={`${part.id}-note`} />
      </section>
    );
  if (part.kind === 'frame')
    return (
      <Frame id={part.id}>
        <Parts parts={part.parts} load={load} />
      </Frame>
    );
  if (part.kind === 'list')
    return (
      <>
        <For each={part.parts}>{(one) => <One part={one} load={load} />}</For>
        <i id={part.id}>x</i>
      </>
    );
  if (part.kind === 'scope') {
    const [text] = resource(() => load!(part.id), { key: part.id });
    return (
      <div id={part.id}>
        <Theme.Provider value="late">
          {text() && <input name={`${part.id}-late`} />}
          <Parts parts={part.parts} load={load} />
        </Theme.Provider>
      </div>
    );
  }
  if (part.kind === 'wait' || part.kind === 'bare') {
    const [text] = resource(() => load!(part.id), { key: part.id });
    if (part.kind === 'bare')
      return (
        <Suspense fallback={<i title="waiting">x</i>}>
          <i id={part.id} title={text()}>
            x
          </i>
          <input name={`${part.id}-field`} />
          <Show when={text()}>
            <input name={`${part.id}-late`} />
          </Show>
          <Parts parts={part.parts} load={load} />
        </Suspense>
      );
    return (
      <div id={part.id}>
        <Suspense fallback={<i title="waiting">x</i>}>
          <i id={`${part.id}-text`}>{text()}</i>
          <Show when={text()}>
            <i id={`${part.id}-late`}>x</i>
          </Show>
          <Parts parts={part.parts} load={load} />
        </Suspense>
        <i lang="de">x</i>
      </div>
    );
  }
  return (
    <>
      <Parts parts={part.parts} load={load} />
      <i id={part.id}>x</i>
    </>
  );
}
