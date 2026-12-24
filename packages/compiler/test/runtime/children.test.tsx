// What a component gives on with `{props.children}` in a fragment.
import { resource, Suspense } from '@brishstack/js/async';
import { type Renderable, render } from '@brishstack/web';
import { expect, test } from 'vitest';

let calls = 0;
const load = async () => {
  // So that a mistake ends the test, and not the test run.
  if (++calls > 20) await new Promise(() => {});
  return 'Ada';
};
function Element() {
  const [name] = resource(load);
  return <p>{name()}</p>;
}
function Text() {
  const [name] = resource(load);
  return (
    <>
      {name()}
      <b>!</b>
    </>
  );
}
function Boundary() {
  const [name] = resource(load);
  return (
    <Suspense fallback="inner">
      <p>{name()}</p>
    </Suspense>
  );
}
const Frame = (props: { children: Renderable }) => (
  <>
    {props.children}
    <i>end</i>
  </>
);

test.each([
  ['an element', Element, '<p>Ada</p>'],
  ['text', Text, 'Ada<b>!</b>'],
  ['a Suspense of its own', Boundary, '<p>Ada</p>'],
])('a component that shows what it fetches as %s fetches once', async (_, Part, html) => {
  calls = 0;
  const host = document.createElement('div');
  const stop = render(
    () => (
      <Suspense fallback="outer">
        <Frame>
          <Part />
        </Frame>
      </Suspense>
    ),
    host,
  );
  await new Promise((done) => setTimeout(done, 20));
  expect([calls, host.innerHTML.replace(/<!---->/g, '')]).toEqual([1, `${html}<i>end</i>`]);
  stop();
});
