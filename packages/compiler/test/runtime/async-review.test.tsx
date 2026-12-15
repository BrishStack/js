// biome-ignore-all lint/a11y: elements to compile, not to be used.
// Cases a review of the async features found.
import { onCleanup, onMount, Show, signal } from '@brishstack/js';
import { ErrorBoundary, lazy, resource, Suspense } from '@brishstack/js/async';
import { Portal, render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { afterEach, expect, test } from 'vitest';

let dispose: (() => void) | undefined;
const host = document.body.appendChild(document.createElement('div'));
afterEach(() => {
  dispose?.();
  dispose = undefined;
  host.textContent = '';
});
const show = (view: () => unknown) => {
  dispose = render(view as never, host);
};
const text = () => host.textContent;
const settle = () => new Promise((resolve) => setTimeout(resolve));
function deferred<T = string>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('a portal under a suspended boundary is not on the page until the boundary is', async () => {
  const request = deferred();
  const Part = () => {
    const [data] = resource(() => request.promise);
    return (
      <Portal>
        <b id="modal">name:{data()}</b>
      </Portal>
    );
  };
  show(() => (
    <Suspense fallback="loading">
      <Part />
    </Suspense>
  ));
  expect(document.getElementById('modal')).toBeNull();
  request.resolve('Ada');
  await settle();
  expect(document.getElementById('modal')?.textContent).toBe('name:Ada');
});

test('onMount under a suspended boundary runs when the content is on the page, and cleans up', async () => {
  const request = deferred();
  const seen: boolean[] = [];
  let cleaned = 0;
  const Part = () => {
    const [data] = resource(() => request.promise);
    let input: HTMLInputElement | undefined;
    onMount(() => {
      seen.push(input!.isConnected);
      return () => cleaned++;
    });
    return (
      <p>
        <input ref={input} />
        {data()}
      </p>
    );
  };
  show(() => (
    <Suspense fallback="loading">
      <Part />
    </Suspense>
  ));
  expect(seen).toEqual([]);
  request.resolve('x');
  await settle();
  expect(seen).toEqual([true]);
  dispose?.();
  dispose = undefined;
  expect(cleaned).toBe(1);
});

test('a boundary stops waiting for a resource that nothing under it reads any more', async () => {
  const [slow, ready] = [deferred(), deferred()];
  const [tab, setTab] = signal('a');
  let a!: () => unknown;
  let b!: () => unknown;
  const App = () => {
    [a] = resource(() => slow.promise);
    [b] = resource(() => ready.promise);
    return (
      <Suspense fallback="loading">
        <Show when={tab() === 'a'} fallback={<p>{b() as string}</p>}>
          <p>{a() as string}</p>
        </Show>
      </Suspense>
    );
  };
  show(() => <App />);
  ready.resolve('B ready');
  await settle();
  expect(text()).toBe('loading');
  setTab('b');
  expect(text()).toBe('B ready');
  setTab('a');
  expect(text()).toBe('loading');
});

test('what the fallback reads does not hold its own boundary back, and it is disposed once hidden', async () => {
  const [content, extra] = [deferred(), deferred()];
  let cleaned = 0;
  const Spinner = () => {
    const [note] = resource(() => extra.promise);
    onCleanup(() => cleaned++);
    return <i>loading {note()}</i>;
  };
  const Part = () => {
    const [data] = resource(() => content.promise);
    return <p>{data()}</p>;
  };
  show(() => (
    <Suspense fallback={<Spinner />}>
      <Part />
    </Suspense>
  ));
  expect(text()).toBe('loading ');
  content.resolve('done');
  await settle();
  expect([text(), cleaned]).toEqual(['done', 1]);
});

test('an error belongs to the scope that made what threw, whatever boundaries are outside', async () => {
  const request = deferred();
  const Page = () => {
    const [data] = resource(() => request.promise);
    return (
      <>
        <b>header </b>
        <ErrorBoundary fallback="inner failed">
          <p>{data()}</p>
        </ErrorBoundary>
      </>
    );
  };
  show(() => (
    <ErrorBoundary fallback="outer failed">
      <Page />
    </ErrorBoundary>
  ));
  request.reject(new Error('x'));
  await settle();
  expect(text()).toBe('header inner failed');
});

test('a plain error fallback stays live, and a function with a default parameter is still called', () => {
  const [lang, setLang] = signal('en');
  const Broken = () => {
    throw new Error('no');
  };
  show(() => (
    <div>
      <ErrorBoundary fallback={lang() === 'en' ? 'Error ' : 'Fehler '}>
        <Broken />
      </ErrorBoundary>
      <ErrorBoundary fallback={(error: unknown = 'none') => (error as Error).message}>
        <Broken />
      </ErrorBoundary>
    </div>
  ));
  setLang('de');
  expect(text()).toBe('Fehler no');
});

test('a cleanup that fails does not replace the error, and the fallback is made once', () => {
  const [bad, setBad] = signal(false);
  const errors: string[] = [];
  const Part = () => {
    onCleanup(() => {
      throw new Error('cleanup');
    });
    const value = () => {
      if (bad()) throw new Error('original');
      return 'fine';
    };
    return <p>{value()}</p>;
  };
  show(() => (
    <ErrorBoundary
      fallback={(error: unknown) => {
        errors.push((error as Error).message);
        return 'failed';
      }}
    >
      <Part />
    </ErrorBoundary>
  ));
  setBad(true);
  expect([text(), errors]).toEqual(['failed', ['original']]);
});

test('lazy tells the boundary of a module without a default export, and preload is quiet when ignored', async () => {
  const Empty = lazy(async () => ({}) as never);
  show(() => (
    <ErrorBoundary fallback={(error: unknown) => (error as Error).message}>
      <Suspense fallback="loading">
        <Empty />
      </Suspense>
    </ErrorBoundary>
  ));
  await settle();
  expect(text()).toContain('default export');
  const Gone = lazy(async () => {
    throw new Error('no chunk');
  });
  const rejected: unknown[] = [];
  const listen = (event: Event) => rejected.push(event);
  globalThis.addEventListener?.('unhandledrejection', listen);
  void Gone.preload();
  await settle();
  globalThis.removeEventListener?.('unhandledrejection', listen);
  expect(rejected).toEqual([]);
});

test('a lazy component that reads a resource of its own shows once the data is there', async () => {
  const data = deferred();
  const Panel = lazy(async () => ({
    default: () => {
      const [value] = resource(() => data.promise);
      return <b>{value()}</b>;
    },
  }));
  show(() => (
    <Suspense fallback="loading">
      <Panel />
    </Suspense>
  ));
  await settle();
  expect(text()).toBe('loading');
  data.resolve('ready');
  await settle();
  expect(text()).toBe('ready');
});

test('a branch made by a function is made once, however what it made changes', async () => {
  const data = deferred();
  let fetches = 0;
  let made = 0;
  const [on, setOn] = signal<string | null>(null);
  const Body = () => {
    const [value] = resource(on, () => {
      fetches++;
      return data.promise;
    });
    return html`<b>${() => value()}</b>`;
  };
  show(() =>
    Show(
      live(
        { when: on },
        {
          children: () => {
            made++;
            return Suspense({
              fallback: 'loading',
              get children() {
                return Body();
              },
            });
          },
        },
      ),
    ),
  );
  setOn('x');
  await settle();
  data.resolve('ready');
  await settle();
  expect([text(), fetches, made]).toEqual(['ready', 1, 1]);
});
