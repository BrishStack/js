import { catchError, createRoot, effect, signal } from '@brishstack/signals';
import { expect, expectTypeOf, test } from 'vitest';
import { resource } from '../src/async/resource.js';
import { serverRender } from '../src/async/server.js';

function deferred<T = string>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
/** Let settled promises run their handlers. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

test('goes from pending to ready, and its flags are reactive', async () => {
  const request = deferred();
  const seen: unknown[] = [];
  const [data] = createRoot(() => {
    const made = resource(() => request.promise);
    effect(() => seen.push([made[0].state, made[0].loading, made[0]()]));
    return made;
  });
  request.resolve('a');
  await settle();
  expect(seen).toEqual([
    ['pending', true, undefined],
    ['ready', false, 'a'],
  ]);
  expectTypeOf(data()).toEqualTypeOf<string | undefined>();
});

test('a value that is not a promise is there at once', () => {
  const [data] = createRoot(() => resource(() => 5));
  expect([data(), data.state, data.loading]).toEqual([5, 'ready', false]);
});

test('fetches again when the source changes, aborts the old request and ignores its answer', async () => {
  const requests = new Map<number, ReturnType<typeof deferred>>();
  const aborted: number[] = [];
  const [id, setId] = signal(1);
  const [data] = createRoot(() =>
    resource(id, (n, { signal: abort }) => {
      requests.set(n, deferred());
      abort.addEventListener('abort', () => aborted.push(n));
      return requests.get(n)!.promise;
    }),
  );
  setId(2);
  requests.get(2)!.resolve('two');
  await settle();
  requests.get(1)!.resolve('one');
  await settle();
  expect([data(), aborted]).toEqual(['two', [1]]);
  setId(3);
  expect([data(), data.state, data.loading]).toEqual(['two', 'refreshing', true]);
});

test('does not fetch while the source is false, null or undefined', () => {
  const [on, setOn] = signal<boolean | null>(null);
  let calls = 0;
  const [data] = createRoot(() => resource(on, () => ++calls));
  expect([calls, data.state]).toEqual([0, 'unresolved']);
  setOn(true);
  expect([calls, data()]).toEqual([1, 1]);
  setOn(false);
  expect([calls, data.state, data()]).toEqual([1, 'ready', 1]);
});

test('keeps the error: reading the data throws it, and the next fetch clears it', async () => {
  let request = deferred();
  const [data, { refetch }] = createRoot(() => resource(() => request.promise));
  const failure = new Error('offline');
  request.reject(failure);
  await settle();
  expect([data.state, data.error, data.loading]).toEqual(['errored', failure, false]);
  expect(data).toThrow(failure);
  const caught: unknown[] = [];
  createRoot(() =>
    catchError(
      () => effect(data),
      (error) => caught.push(error),
    ),
  );
  expect(caught).toEqual([failure]);
  request = deferred();
  refetch();
  expect([data.state, data.error]).toEqual(['pending', undefined]);
  request.resolve('back');
  await settle();
  expect(data()).toBe('back');
});

test('a fetcher that throws at once is an error, not a crash', () => {
  const [data] = createRoot(() =>
    resource(() => {
      throw new Error('no');
    }),
  );
  expect(data.state).toBe('errored');
});

test('mutate writes the value and drops the request under way', async () => {
  const request = deferred();
  const [data, { mutate }] = createRoot(() => resource(() => request.promise, { initialValue: 'start' }));
  expect([data(), data.state]).toEqual(['start', 'refreshing']);
  mutate('mine');
  request.resolve('theirs');
  await settle();
  expect([data(), data.state]).toEqual(['mine', 'ready']);
  expectTypeOf(data()).toEqualTypeOf<string>();
});

test('is aborted with its owner', () => {
  let aborted = false;
  const dispose = createRoot((dispose) => {
    resource(({ signal: abort }) => {
      abort.addEventListener('abort', () => {
        aborted = true;
      });
      return deferred().promise;
    });
    return dispose;
  });
  dispose();
  expect(aborted).toBe(true);
});

test('an empty source after a failure clears the error and keeps the last value', async () => {
  let fail = false;
  const [on, setOn] = signal<number | null>(1);
  const [data] = createRoot(() =>
    resource(on, () => {
      if (fail) throw new Error('x');
      return 'v1';
    }),
  );
  fail = true;
  setOn(2);
  expect(data.state).toBe('errored');
  setOn(null);
  expect([data.state, data.error, data()]).toEqual(['ready', undefined, 'v1']);
});

test('a fetch after a failure keeps the value there was before', async () => {
  let fail = true;
  const request = deferred();
  const [data, { refetch }] = createRoot(() =>
    resource(
      () => {
        if (fail) throw new Error('x');
        return request.promise;
      },
      { initialValue: 'init' },
    ),
  );
  fail = false;
  refetch();
  expect([data.state, data()]).toEqual(['refreshing', 'init']);
});

test('does nothing once its owner is disposed', () => {
  let calls = 0;
  const made = createRoot((dispose) => {
    const [data, actions] = resource(() => {
      calls++;
      return deferred().promise;
    });
    return { data, actions, dispose };
  });
  made.dispose();
  made.actions.refetch();
  made.actions.mutate('x');
  expect([calls, made.data.state]).toEqual([1, 'unresolved']);
});

test('keyed resource outside SSR/hydration works normally with no serverRender active', async () => {
  const req = deferred<string>();
  const [data] = createRoot(() => resource(() => req.promise, { key: 'plain' }));
  req.resolve('value');
  await settle();
  expect(data()).toBe('value');
});

test('captures per-render pending and data bags so chained resources stay isolated across renders', async () => {
  const pendingA = new Set<PromiseLike<unknown>>();
  const dataA: Record<string, unknown> = {};
  const pendingB = new Set<PromiseLike<unknown>>();
  const dataB: Record<string, unknown> = {};

  const a1 = deferred<string>();
  const a2 = deferred<string>();
  const b1 = deferred<string>();
  const b2 = deferred<string>();

  let disposeA!: () => void;
  let disposeB!: () => void;

  try {
    serverRender.pending = pendingA;
    serverRender.data = dataA;
    createRoot((dispose) => {
      disposeA = dispose;
      const [r1] = resource(() => a1.promise, { key: 'first' });
      resource(r1, (v) => a2.promise.then((w) => `${v}:${w}`), { key: 'second' });
    });

    serverRender.pending = pendingB;
    serverRender.data = dataB;
    createRoot((dispose) => {
      disposeB = dispose;
      const [r1] = resource(() => b1.promise, { key: 'first' });
      resource(r1, (v) => b2.promise.then((w) => `${v}:${w}`), { key: 'second' });
    });

    // Clear active serverRender as happens outside synchronous rendering().
    serverRender.pending = null;
    serverRender.data = null;
    expect(pendingA.size).toBe(1);
    expect(pendingB.size).toBe(1);
    pendingA.clear();
    pendingB.clear();

    // Resolving A's first resource while serverRender is null registers A's second resource ONLY in pendingA.
    a1.resolve('A1');
    await settle();
    expect(pendingA.size).toBe(1);
    expect(pendingB.size).toBe(0);

    // Even if another render is active on serverRender when B's first resource resolves, B stays in pendingB.
    serverRender.pending = pendingA;
    serverRender.data = dataA;
    b1.resolve('B1');
    await settle();
    serverRender.pending = null;
    serverRender.data = null;
    expect(pendingA.size).toBe(1);
    expect(pendingB.size).toBe(1);

    a2.resolve('A2');
    b2.resolve('B2');
    await settle();

    expect(dataA).toEqual({ first: 'A1', second: 'A1:A2' });
    expect(dataB).toEqual({ first: 'B1', second: 'B1:B2' });
  } finally {
    serverRender.pending = null;
    serverRender.data = null;
    disposeA?.();
    disposeB?.();
  }
});
