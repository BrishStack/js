// biome-ignore-all lint/a11y: elements to compile, not to be used.
// Suspense, error boundaries and lazy components, in compiled JSX against the DOM.
import { type Component, For, onCleanup, Show, signal } from '@brishstack/js';
import { ErrorBoundary, lazy, resource, Suspense } from '@brishstack/js/async';
import { render } from '@brishstack/web';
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

test('Suspense shows the fallback until every resource read under it has a value', async () => {
  const [a, b] = [deferred(), deferred()];
  let made = 0;
  const Part = (props: { from: Promise<string> }) => {
    made++;
    const [data] = resource(() => props.from);
    return <p>{data()}</p>;
  };
  show(() => (
    <Suspense fallback={<i>loading</i>}>
      <h1>title</h1>
      <Part from={a.promise} />
      <Part from={b.promise} />
    </Suspense>
  ));
  expect(text()).toBe('loading');
  a.resolve('A');
  await settle();
  expect(text()).toBe('loading');
  b.resolve('B');
  await settle();
  expect(text()).toBe('titleAB');
  expect(made).toBe(2);
});

test('a refetch keeps the old content on screen', async () => {
  let request = deferred();
  let refetch!: () => void;
  const Part = () => {
    const [data, actions] = resource(() => request.promise);
    refetch = actions.refetch;
    return (
      <p>
        {data()} {data.loading ? '…' : ''}
      </p>
    );
  };
  show(() => (
    <Suspense fallback="loading">
      <Part />
    </Suspense>
  ));
  request.resolve('one');
  await settle();
  request = deferred();
  refetch();
  expect(text()).toBe('one …');
  request.resolve('two');
  await settle();
  expect(text()).toBe('two ');
});

test('a resource read only later suspends then', async () => {
  const request = deferred();
  const [open, setOpen] = signal(false);
  const Part = () => {
    const [data] = resource(() => request.promise);
    return <b>{data()}</b>;
  };
  show(() => (
    <Suspense fallback="loading">
      <u>here</u>
      <Show when={open()}>
        <Part />
      </Show>
    </Suspense>
  ));
  expect(text()).toBe('here');
  setOpen(true);
  expect(text()).toBe('loading');
  request.resolve('there');
  await settle();
  expect(text()).toBe('herethere');
});

test('ErrorBoundary shows its fallback for errors while rendering and updating, and reset tries again', () => {
  const [bad, setBad] = signal(false);
  let cleaned = 0;
  const Part = () => {
    onCleanup(() => cleaned++);
    const value = () => {
      if (bad()) throw new Error('broke');
      return 'fine';
    };
    return <p>{value()}</p>;
  };
  let again!: () => void;
  show(() => (
    <ErrorBoundary
      fallback={(error: unknown, reset: () => void) => {
        again = reset;
        return <i>{(error as Error).message}</i>;
      }}
    >
      <Part />
    </ErrorBoundary>
  ));
  expect(text()).toBe('fine');
  setBad(true);
  expect(text()).toBe('broke');
  expect(cleaned).toBe(1);
  setBad(false);
  again();
  expect(text()).toBe('fine');
});

test('ErrorBoundary takes a plain fallback, and catches a failed resource', async () => {
  const request = deferred();
  const Part = () => {
    const [data] = resource(() => request.promise);
    return <p>{data()}</p>;
  };
  show(() => (
    <ErrorBoundary fallback={<i>failed</i>}>
      <Suspense fallback="loading">
        <Part />
      </Suspense>
    </ErrorBoundary>
  ));
  expect(text()).toBe('loading');
  request.reject(new Error('x'));
  await settle();
  expect(text()).toBe('failed');
});

test('an error with no boundary inside reaches the outer one', () => {
  const Broken = () => {
    throw new Error('at once');
  };
  show(() => (
    <ErrorBoundary fallback="outer">
      <ErrorBoundary
        fallback={(error: unknown) => {
          throw error;
        }}
      >
        <Broken />
      </ErrorBoundary>
    </ErrorBoundary>
  ));
  expect(text()).toBe('outer');
});

test('lazy loads once, suspends while loading, and then renders at once', async () => {
  const module = deferred<{ default: Component<{ name: string }> }>();
  let loads = 0;
  const Hello = lazy(() => {
    loads++;
    return module.promise;
  });
  const [name, setName] = signal('Ada');
  show(() => (
    <Suspense fallback="loading">
      <Hello name={name()} />
    </Suspense>
  ));
  expect(text()).toBe('loading');
  module.resolve({ default: (props) => <b>hi {props.name}</b> });
  await settle();
  expect(text()).toBe('hi Ada');
  setName('Bo');
  expect(text()).toBe('hi Bo');
  dispose?.();
  host.textContent = '';
  show(() => <Hello name="Cy" />);
  expect([text(), loads]).toEqual(['hi Cy', 1]);
});

test('lazy reports a failed load to the boundary, and loads again next time', async () => {
  let fail = true;
  const Part = lazy(async () => {
    if (fail) throw new Error('no chunk');
    return { default: () => <b>ok</b> };
  });
  let again!: () => void;
  show(() => (
    <ErrorBoundary
      fallback={(_: unknown, reset: () => void) => {
        again = reset;
        return 'failed';
      }}
    >
      <Suspense fallback="loading">
        <Part />
      </Suspense>
    </ErrorBoundary>
  ));
  await settle();
  expect(text()).toBe('failed');
  fail = false;
  again();
  await settle();
  expect(text()).toBe('ok');
});

test('a part removed while it loads stops holding its boundary back', async () => {
  const request = deferred();
  const [open, setOpen] = signal(true);
  const Part = () => {
    const [data] = resource(() => request.promise);
    return <b>{data()}</b>;
  };
  show(() => (
    <Suspense fallback="loading">
      <u>page</u>
      <Show when={open()}>
        <Part />
      </Show>
    </Suspense>
  ));
  expect(text()).toBe('loading');
  setOpen(false);
  expect(text()).toBe('page');
  request.resolve('late');
  await settle();
  expect(text()).toBe('page');
});

test('an inner boundary waits on its own', async () => {
  const [outer, inner] = [deferred(), deferred()];
  const Part = (props: { from: Promise<string> }) => {
    const [data] = resource(() => props.from);
    return <p>{data()}</p>;
  };
  show(() => (
    <Suspense fallback="all">
      <Part from={outer.promise} />
      <Suspense fallback="rest">
        <Part from={inner.promise} />
      </Suspense>
    </Suspense>
  ));
  expect(text()).toBe('all');
  outer.resolve('one ');
  await settle();
  expect(text()).toBe('one rest');
  inner.resolve('two');
  await settle();
  expect(text()).toBe('one two');
});

test('reset with children that still fail shows the fallback again, once per try', () => {
  let tries = 0;
  const Broken = () => {
    tries++;
    throw new Error('still broken');
  };
  let again!: () => void;
  show(() => (
    <ErrorBoundary
      fallback={(_: unknown, reset: () => void) => {
        again = reset;
        return 'failed';
      }}
    >
      <Broken />
    </ErrorBoundary>
  ));
  again();
  expect([text(), tries]).toEqual(['failed', 2]);
});

test('ErrorBoundary catches a list row that fails when the list changes', () => {
  const [names, setNames] = signal(['a']);
  const Row = (props: { name: string }) => {
    if (props.name === 'bad') throw new Error('bad row');
    return <li>{props.name}</li>;
  };
  show(() => (
    <ErrorBoundary fallback="failed">
      <ul>
        <For each={names()}>{(name: string) => <Row name={name} />}</For>
      </ul>
    </ErrorBoundary>
  ));
  setNames(['a', 'b']);
  expect(text()).toBe('ab');
  setNames(['a', 'b', 'bad']);
  expect(text()).toBe('failed');
});

test('a source that changes while suspended keeps one hold on the boundary', async () => {
  const requests: ReturnType<typeof deferred<string>>[] = [];
  const [id, setId] = signal(1);
  const Part = () => {
    const [data] = resource(id, () => {
      requests.push(deferred());
      return requests[requests.length - 1]!.promise;
    });
    return <p>{data()}</p>;
  };
  show(() => (
    <Suspense fallback="loading">
      <Part />
    </Suspense>
  ));
  setId(2);
  requests[1]!.resolve('second');
  await settle();
  expect(text()).toBe('second');
});
