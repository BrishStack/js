import { Show, signal } from '@brishstack/js';
import { Dynamic, render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';

let created = 0;
let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.textContent = '';
  created = 0;
});
const mount = (view: () => unknown) => {
  const host = document.body.appendChild(document.createElement('div'));
  dispose = render(view as never, host);
  return host;
};

/** A component with its own state: recreating it loses the state. */
const Stateful = () => {
  created++;
  const [on, setOn] = signal(false);
  return (
    <>
      <button type="button" onClick={() => setOn(true)}>
        x
      </button>
      <Show when={on()}>
        <b>on</b>
      </Show>
    </>
  );
};
const click = (host: Element) => host.querySelector('button')?.click();

test('a stateful child given through a spread is not recreated when its own state changes', () => {
  const props = {
    get children() {
      return <Stateful />;
    },
  };
  const host = mount(() => <div {...props} />);
  click(host);
  expect(host.textContent).toBe('xon');
  expect(created).toBe(1);
});

test('the same through Dynamic', () => {
  const host = mount(() => (
    <Dynamic component="div">
      <Stateful />
    </Dynamic>
  ));
  click(host);
  expect(host.textContent).toBe('xon');
  expect(created).toBe(1);
});

test('a conditional stateful child inside an element is not recreated by its own state', () => {
  const [show, setShow] = signal(true);
  const host = mount(() => <div>{show() && <Stateful />}</div>);
  click(host);
  expect(host.textContent).toBe('xon');
  expect(created).toBe(1);
  setShow(false);
  expect(host.textContent).toBe('');
  setShow(true);
  expect(created).toBe(2);
  expect(host.textContent).toBe('x');
});

test('a static sibling and a conditional stateful child, through Dynamic', () => {
  const [show] = signal(true);
  const host = mount(() => (
    <Dynamic component="div">
      <i>a</i>
      {show() && <Stateful />}
    </Dynamic>
  ));
  click(host);
  expect(host.textContent).toBe('axon');
  expect(created).toBe(1);
});
