// Runs in plain Node: no `document`, no `window`.
import { memo, renderEffect, signal } from '@brishstack/js';
import { resource, Suspense } from '@brishstack/js/async';
import { html } from '@brishstack/web/html';
import { renderToStream, renderToStringAsync } from '@brishstack/web/server';
import { expect, test } from 'vitest';

function deferred<T = string>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function readStream(stream: ReadableStream<string>): Promise<string[]> {
  const reader = stream.getReader();
  const chunks: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  return chunks;
}

function parseDataScript(output: string): Record<string, unknown> {
  const match = output.match(/<script type="application\/json" data-bs-data>([\s\S]*?)<\/script>/);
  expect(match).not.toBeNull();
  return JSON.parse(match![1]!);
}

test('renderToStringAsync waits for chained dependent resources and serializes all keyed values', async () => {
  const step1 = deferred<string>();
  const step2 = deferred<string>();
  const step3 = deferred<string>();

  const Page = () => {
    const [r1] = resource(() => step1.promise, { key: 'r1' });
    const derived = memo(() => {
      const v = r1();
      return v ? `${v}-mid` : undefined;
    });
    const [r2] = resource(derived, (from) => step2.promise.then((v) => `${from}:${v}`), { key: 'r2' });
    const [r3] = resource(r2, (from) => step3.promise.then((v) => `${from}:${v}`), { key: 'r3' });
    return Suspense({
      fallback: 'loading',
      get children() {
        return html`<p>${() => r1()}|${() => r2()}|${() => r3()}</p>`;
      },
    });
  };

  const pending = renderToStringAsync(Page);
  await Promise.resolve();
  step1.resolve('one');
  await new Promise((r) => setTimeout(r, 10));
  step2.resolve('two');
  await new Promise((r) => setTimeout(r, 10));
  step3.resolve('three');

  const out = await pending;
  expect(out).toContain('<p>one|one-mid:two|one-mid:two:three</p>');
  expect(parseDataScript(out)).toEqual({
    r1: 'one',
    r2: 'one-mid:two',
    r3: 'one-mid:two:three',
  });
});

test('renderToStream waits for chained dependent resources before emitting the swap chunk', async () => {
  const step1 = deferred<string>();
  const step2 = deferred<string>();

  const Page = () => {
    const [r1] = resource(() => step1.promise, { key: 'user' });
    const [r2] = resource(r1, (user) => step2.promise.then((role) => `${user}@${role}`), { key: 'profile' });
    return Suspense({
      fallback: html`<span>loading…</span>`,
      get children() {
        return html`<main>${() => r1()} (${() => r2()})</main>`;
      },
    });
  };

  const stream = renderToStream(Page);
  const reading = readStream(stream);
  await new Promise((r) => setTimeout(r, 10));
  step1.resolve('ada');
  await new Promise((r) => setTimeout(r, 10));
  step2.resolve('admin');

  const chunks = await reading;
  expect(chunks).toHaveLength(2);
  expect(chunks[0]).toContain('<span>loading…</span>');
  expect(chunks[1]).toContain('<main>ada (ada@admin)</main>');
  expect(parseDataScript(chunks[1]!)).toEqual({
    user: 'ada',
    profile: 'ada@admin',
  });
});

test('renderToStringAsync tracks a resource created inside a renderEffect after an earlier resource resolves', async () => {
  const step1 = deferred<string>();
  const step2 = deferred<string>();

  const Page = () => {
    const [r1] = resource(() => step1.promise, { key: 'first' });
    const [dynamicRead, setDynamicRead] = signal<(() => string | undefined) | undefined>(undefined);
    renderEffect(() => {
      const value = r1();
      if (value) {
        const [r2] = resource(() => step2.promise.then((suffix) => `${value}-${suffix}`), { key: 'second' });
        setDynamicRead(() => r2);
      }
    });
    return Suspense({
      fallback: 'loading',
      get children() {
        return html`<div>${() => r1()}:${() => dynamicRead()?.()}</div>`;
      },
    });
  };

  const pending = renderToStringAsync(Page);
  await new Promise((r) => setTimeout(r, 10));
  step1.resolve('alpha');
  await new Promise((r) => setTimeout(r, 10));
  step2.resolve('beta');

  const out = await pending;
  expect(out).toContain('<div>alpha:alpha-beta</div>');
  expect(parseDataScript(out)).toEqual({ first: 'alpha', second: 'alpha-beta' });
});

test('concurrent overlapping renderToStringAsync calls with chained keyed resources never cross-contaminate', async () => {
  const reqA = { id: 'A', user: deferred<string>(), posts: deferred<string>() };
  const reqB = { id: 'B', user: deferred<string>(), posts: deferred<string>() };
  const reqC = { id: 'C', user: deferred<string>(), posts: deferred<string>() };

  const makePage = (req: typeof reqA) => () => {
    const [user] = resource(() => req.user.promise, { key: 'user' });
    const [posts] = resource(user, (u) => req.posts.promise.then((p) => `${u}:${p}`), { key: 'posts' });
    return Suspense({
      fallback: html`<em>wait-${req.id}</em>`,
      get children() {
        return html`<section data-req=${req.id}>${() => user()}/${() => posts()}</section>`;
      },
    });
  };

  const pA = renderToStringAsync(makePage(reqA), { hydrate: true });
  const pB = renderToStringAsync(makePage(reqB), { hydrate: true });
  const pC = renderToStringAsync(makePage(reqC), { hydrate: true });

  // Resolve completely out of order across all three in-flight renders.
  await new Promise((r) => setTimeout(r, 5));
  reqB.user.resolve('bob');
  reqC.user.resolve('cara');
  await new Promise((r) => setTimeout(r, 5));
  reqA.user.resolve('ada');
  reqC.posts.resolve('3-posts');
  await new Promise((r) => setTimeout(r, 5));
  reqA.posts.resolve('1-post');
  await new Promise((r) => setTimeout(r, 5));
  reqB.posts.resolve('2-posts');

  const [outA, outB, outC] = await Promise.all([pA, pB, pC]);

  expect(outA).toContain('<section data-hk="1" data-ht data-req="A">ada/ada:1-post</section>');
  expect(parseDataScript(outA)).toEqual({ user: 'ada', posts: 'ada:1-post' });

  expect(outB).toContain('<section data-hk="1" data-ht data-req="B">bob/bob:2-posts</section>');
  expect(parseDataScript(outB)).toEqual({ user: 'bob', posts: 'bob:2-posts' });

  expect(outC).toContain('<section data-hk="1" data-ht data-req="C">cara/cara:3-posts</section>');
  expect(parseDataScript(outC)).toEqual({ user: 'cara', posts: 'cara:3-posts' });
});

test('concurrent overlapping renderToStream and renderToStringAsync calls resolve out of order without leaking state', async () => {
  const s1 = { user: deferred<string>(), detail: deferred<string>() };
  const s2 = { user: deferred<string>(), detail: deferred<string>() };
  const s3 = { user: deferred<string>(), detail: deferred<string>() };

  const makePage =
    (label: string, d: { user: ReturnType<typeof deferred<string>>; detail: ReturnType<typeof deferred<string>> }) =>
    () => {
      const [user] = resource(() => d.user.promise, { key: 'user' });
      const [detail] = resource(user, (u) => d.detail.promise.then((info) => `${u}-${info}`), { key: 'detail' });
      return Suspense({
        fallback: html`<span>pending-${label}</span>`,
        get children() {
          return html`<article>${label}:${() => user()}:${() => detail()}</article>`;
        },
      });
    };

  const streamA = readStream(renderToStream(makePage('S1', s1), { nonce: 'nonce-1' }));
  const streamB = readStream(renderToStream(makePage('S2', s2), { nonce: 'nonce-2' }));
  const asyncC = renderToStringAsync(makePage('A3', s3));

  await new Promise((r) => setTimeout(r, 5));
  s2.user.resolve('u2');
  s3.user.resolve('u3');
  await new Promise((r) => setTimeout(r, 5));
  s1.user.resolve('u1');
  s3.detail.resolve('d3');
  await new Promise((r) => setTimeout(r, 5));
  s2.detail.resolve('d2');
  await new Promise((r) => setTimeout(r, 5));
  s1.detail.resolve('d1');

  const [chunksA, chunksB, outC] = await Promise.all([streamA, streamB, asyncC]);

  expect(chunksA).toHaveLength(2);
  expect(chunksA[0]).toContain('<span>pending-S1</span>');
  expect(chunksA[1]).toContain('<article>S1:u1:u1-d1</article>');
  expect(chunksA[1]).toContain('<script nonce="nonce-1">(function()');
  expect(parseDataScript(chunksA[1]!)).toEqual({ user: 'u1', detail: 'u1-d1' });

  expect(chunksB).toHaveLength(2);
  expect(chunksB[0]).toContain('<span>pending-S2</span>');
  expect(chunksB[1]).toContain('<article>S2:u2:u2-d2</article>');
  expect(chunksB[1]).toContain('<script nonce="nonce-2">(function()');
  expect(parseDataScript(chunksB[1]!)).toEqual({ user: 'u2', detail: 'u2-d2' });

  expect(outC).toContain('<article>A3:u3:u3-d3</article>');
  expect(parseDataScript(outC)).toEqual({ user: 'u3', detail: 'u3-d3' });
});

test('renderToStream emits and attribute-escapes CSP nonce on the inline swap script when provided', async () => {
  const renderWithNonce = async (nonce?: string) => {
    const d = deferred<string>();
    const stream = renderToStream(
      () => {
        const [val] = resource(() => d.promise, { key: 'k' });
        return Suspense({
          fallback: 'loading',
          get children() {
            return html`<p>${() => val()}</p>`;
          },
        });
      },
      nonce === undefined ? {} : { nonce },
    );
    const reading = readStream(stream);
    await Promise.resolve();
    d.resolve('ok');
    return reading;
  };

  // Omitted: no nonce attribute on the inline swap script.
  const withoutNonce = await renderWithNonce();
  expect(withoutNonce).toHaveLength(2);
  expect(withoutNonce[1]).toContain('<script>(function()');
  expect(withoutNonce[1]).not.toContain('nonce=');

  // Provided: emitted on the inline swap script, not on the JSON data script.
  const withNonce = await renderWithNonce('abc123+/=');
  expect(withNonce).toHaveLength(2);
  expect(withNonce[1]).toContain('<script nonce="abc123+/=">(function()');
  expect(withNonce[1]).toContain('<script type="application/json" data-bs-data>{"k":"ok"}</script>');

  // Special HTML attribute characters are escaped with escapeHtml(nonce, true).
  const escaped = await renderWithNonce('x" onclick="alert(1)&<script>');
  expect(escaped).toHaveLength(2);
  expect(escaped[1]).toContain('<script nonce="x&quot; onclick=&quot;alert(1)&amp;&lt;script&gt;">(function()');

  // Empty string nonce is omitted.
  const empty = await renderWithNonce('');
  expect(empty).toHaveLength(2);
  expect(empty[1]).toContain('<script>(function()');
  expect(empty[1]).not.toContain('nonce=');
});
