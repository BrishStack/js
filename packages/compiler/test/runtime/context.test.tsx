import { createContext, signal, useContext } from '@brishstack/js';
import { render } from '@brishstack/web';
import { afterEach, expect, test } from 'vitest';

const Ctx = createContext('none');
const Child = () => <b>{useContext(Ctx)}</b>;

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.textContent = '';
});
const mount = (view: () => unknown) => {
  const host = document.body.appendChild(document.createElement('div'));
  dispose = render(view as never, host);
  return host;
};

test('a child made only when a condition holds sees the context of the Provider it is directly under', () => {
  const [on, setOn] = signal(true);
  const host = mount(() => <Ctx.Provider value="yes">{on() && <Child />}</Ctx.Provider>);
  expect(host.textContent).toBe('yes');
  setOn(false);
  expect(host.textContent).toBe('');
  setOn(true);
  expect(host.textContent).toBe('yes');
});

test('a mix of static and conditional children all see it', () => {
  const [on] = signal(true);
  const host = mount(() => (
    <Ctx.Provider value="yes">
      <Child />
      {on() && <Child />}
      {on() ? <Child /> : null}
    </Ctx.Provider>
  ));
  expect(host.textContent).toBe('yesyesyes');
});
