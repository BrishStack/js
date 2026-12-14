import { afterEach, expect, test } from 'vitest';
import { createRoot } from '@brishstack/signals';
import { Portal, render } from '../../src/index.js';
import { addEventListener, createComponent, delegateEvents, spread } from '../../src/index.js';

// Markup can shadow a property of `document` or of a `<form>` with an element of that name. None of
// it may change which delegated handlers run. Clicks are `el.click()`: the locator behind
// `userEvent.click` walks the DOM through the same shadowed properties and can hang.

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.textContent = '';
});

const calls: string[] = [];

function add<K extends keyof HTMLElementTagNameMap>(parent: Node, tag: K): HTMLElementTagNameMap[K] {
  // Not `appendChild`: `parent` may be a form whose controls shadow its methods.
  const node = document.createElement(tag);
  Node.prototype.appendChild.call(parent, node);
  return node;
}

function listen(node: Element, name: string): void {
  addEventListener(node, 'click', () => calls.push(name), true);
}

function button(parent: Node): HTMLButtonElement {
  const go = add(parent, 'button');
  go.type = 'button';
  go.textContent = 'go';
  listen(go, 'button');
  return go;
}

function setup(): { app: HTMLDivElement; user: HTMLDivElement } {
  calls.length = 0;
  delegateEvents(['click']);
  const app = add(document.body, 'div');
  listen(app, 'app');
  const user = add(document.body, 'div');
  listen(user, 'user');
  return { app, user };
}

/** A button rendered by a Portal placed in `place`. */
function portalled(place: Element): HTMLButtonElement {
  const go = button(document.createElement('div'));
  dispose = render(() => createComponent(Portal, { children: go }), place);
  return go;
}

for (const name of ['host', 'parentNode']) {
  for (const markup of [`<img name="${name}">`, `<form name="${name}"></form>`]) {
    test(`${markup} elsewhere does not add its ancestors to a portal click`, () => {
      const { app, user } = setup();
      user.innerHTML = markup;
      portalled(app).click();
      expect(calls).toEqual(['button', 'app']);
    });
  }
}

for (const name of ['host', 'parentNode', 'nodeType', 'contains', 'disabled', '$$click', 'handleEvent']) {
  test(`a control named ${name} changes nothing for delegated handlers on and above its form`, () => {
    const { app } = setup();
    const form = add(app, 'form');
    listen(form, 'form');
    form.insertAdjacentHTML('beforeend', `<input name="${name}">`);
    button(form).click();
    expect(calls).toEqual(['button', 'form', 'app']);
  });

  test(`a portal placed in a form with a control named ${name} reaches the form and above`, () => {
    const { app } = setup();
    const form = add(app, 'form');
    listen(form, 'form');
    form.insertAdjacentHTML('beforeend', `<input name="${name}">`);
    portalled(form).click();
    expect(calls).toEqual(['button', 'form', 'app']);
  });
}

test('a control named $$click in a form without a handler is not called', () => {
  const { app } = setup();
  const form = add(app, 'form');
  form.insertAdjacentHTML('beforeend', '<input name="$$click">');
  const errors: unknown[] = [];
  const onError = (e: ErrorEvent) => {
    errors.push(e.message);
    e.preventDefault();
  };
  window.addEventListener('error', onError);
  button(form).click();
  window.removeEventListener('error', onError);
  expect(errors).toEqual([]);
  expect(calls).toEqual(['button', 'app']);
});

test('a handler that cannot be called is skipped', () => {
  const { app } = setup();
  const box = add(app, 'div');
  addEventListener(box, 'click', 'nope' as unknown as () => void, true);
  const errors: unknown[] = [];
  const onError = (e: ErrorEvent) => {
    errors.push(e.message);
    e.preventDefault();
  };
  window.addEventListener('error', onError);
  button(box).click();
  window.removeEventListener('error', onError);
  expect(errors).toEqual([]);
  expect(calls).toEqual(['button', 'app']);
});

test('<img name="addEventListener"> does not stop delegation or spread', () => {
  const { app, user } = setup();
  user.innerHTML = '<img name="addEventListener"><img name="removeEventListener">';
  delegateEvents(['click']);
  const go = add(app, 'button');
  createRoot((d) => {
    dispose = d;
    spread(go, { onClick: () => calls.push('button') });
  });
  go.click();
  expect(calls).toEqual(['button', 'app']);
});

/** A form whose controls shadow both listener methods. It never submits: Firefox would, on a made-up event. */
function shadowingForm(): HTMLFormElement {
  const form = add(setup().app, 'form');
  form.addEventListener('submit', (e) => e.preventDefault());
  form.insertAdjacentHTML('beforeend', '<input name="addEventListener"><input name="removeEventListener">');
  return form;
}

const submit = (form: Element) => form.dispatchEvent(new Event('submit', { cancelable: true }));

for (const key of ['on:submit', 'onSubmit']) {
  test(`${key} from spread works on a form with controls named like the listener methods`, () => {
    const form = shadowingForm();
    createRoot((d) => {
      dispose = d;
      spread(form, { [key]: () => calls.push('submit') });
    });
    submit(form);
    dispose!();
    dispose = undefined;
    submit(form);
    expect(calls).toEqual(['submit']);
  });
}

test('addEventListener works on a form with controls named like the listener methods', () => {
  const form = shadowingForm();
  createRoot((d) => {
    dispose = d;
    addEventListener(form, 'submit', () => calls.push('submit'));
  });
  submit(form);
  dispose!();
  dispose = undefined;
  submit(form);
  expect(calls).toEqual(['submit']);
});
