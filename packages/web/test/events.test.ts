import { afterEach, expect, test, vi } from 'vitest';
import { type Accessor, createRoot, onCleanup, signal, useContext } from '@brishstack/signals';
import { createContext } from '@brishstack/js';
import { DELEGATED } from '../src/dom/events.js';
import { addEventListener, delegateEvents, type EventHandler, use } from '../src/index.js';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.textContent = '';
});

function mount<T extends Element = HTMLButtonElement>(tag = 'button', parent: Node = document.body): T {
  const el = document.createElement(tag) as unknown as T;
  parent.appendChild(el);
  return el;
}

const fire = (el: EventTarget, type: string, init: EventInit = { bubbles: true, composed: true }) => {
  const event = new Event(type, { cancelable: true, ...init });
  el.dispatchEvent(event);
  return event;
};

test('one document listener per type for 1,000 rows', () => {
  const doc = document.implementation.createHTMLDocument();
  const spy = vi.spyOn(EventTarget.prototype, 'addEventListener');
  delegateEvents(['click', 'input'], doc);
  const handler = vi.fn();
  const rows = Array.from({ length: 1000 }, () => {
    const row = doc.body.appendChild(doc.createElement('div'));
    addEventListener(row, 'click', handler, true);
    return row;
  });
  const onDoc = spy.mock.calls.filter((_, i) => spy.mock.contexts[i] === doc);
  expect(onDoc.map((call) => call[0])).toEqual(['click', 'input']);
  // No row has a listener of its own (in browsers the document's calls pass through this spy too).
  expect(spy.mock.contexts.filter((context) => context !== doc)).toEqual([]);
  // Delegating the same type again adds no second listener, so a handler runs once.
  delegateEvents(['click'], doc);
  rows[500]!.click();
  expect(handler).toHaveBeenCalledTimes(1);
});

test('the handler gets the event and currentTarget is its element', () => {
  delegateEvents(['click']);
  const outer = mount<HTMLElement>('div');
  const button = mount('button', outer);
  const text = button.appendChild(document.createElement('span'));
  const seen: unknown[] = [];
  function handler(this: unknown, e: Event) {
    seen.push([e.type, e.currentTarget, e.target, this]);
  }
  addEventListener(button, 'click', handler, true);
  addEventListener(outer, 'click', handler, true);
  const event = fire(text, 'click');
  expect(seen).toEqual([
    ['click', button, text, button],
    ['click', outer, text, outer],
  ]);
  // After the dispatch the event is as the browser left it.
  expect(event.currentTarget).toBeNull();
  expect(event.target).toBe(text);
});

test('a delegated handler object has its handleEvent called', () => {
  delegateEvents(['click']);
  const button = mount();
  const handler = {
    calls: [] as unknown[],
    handleEvent(e: Event) {
      this.calls.push(e.currentTarget);
    },
  };
  addEventListener(button, 'click', handler, true);
  button.click();
  expect(handler.calls).toEqual([button]);
});

test('stopPropagation stops delegated ancestors', () => {
  delegateEvents(['click']);
  const outer = mount<HTMLElement>('div');
  const button = mount('button', outer);
  const parent = vi.fn();
  addEventListener(outer, 'click', parent, true);
  addEventListener(button, 'click', (e) => e.stopPropagation(), true);
  button.click();
  expect(parent).not.toHaveBeenCalled();
});

test('disabled elements do not fire', () => {
  delegateEvents(['click']);
  const outer = mount<HTMLElement>('div');
  const button = mount('button', outer);
  const inner = button.appendChild(document.createElement('span'));
  const own = vi.fn();
  const parent = vi.fn();
  addEventListener(button, 'click', own, true);
  addEventListener(outer, 'click', parent, true);
  button.disabled = true;
  fire(inner, 'click');
  expect(own).not.toHaveBeenCalled();
  expect(parent).toHaveBeenCalledTimes(1);
  button.disabled = false;
  fire(inner, 'click');
  expect(own).toHaveBeenCalledTimes(1);
});

test('events inside shadow DOM reach the handler', () => {
  delegateEvents(['input']);
  const wrapper = mount<HTMLElement>('div');
  const host = mount<HTMLElement>('div', wrapper);
  const input = mount<HTMLInputElement>('input', host.attachShadow({ mode: 'open' }));
  const seen: unknown[] = [];
  const handler = (e: Event) => seen.push([e.currentTarget, e.target]);
  addEventListener(input, 'input', handler, true);
  addEventListener(wrapper, 'input', handler, true);
  fire(input, 'input');
  // As with native listeners, the target is the real element inside and the host outside.
  expect(seen).toEqual([
    [input, input],
    [wrapper, host],
  ]);
});

test('a link is not mistaken for a shadow root', () => {
  delegateEvents(['click']);
  const outer = mount<HTMLElement>('div');
  const link = mount<HTMLAnchorElement>('a', outer);
  link.href = 'https://example.com/';
  const inner = link.appendChild(document.createElement('span'));
  let target: unknown;
  addEventListener(outer, 'click', (e) => (target = e.target), true);
  link.addEventListener('click', (e) => e.preventDefault());
  fire(inner, 'click');
  expect(target).toBe(inner);
});

test('focus, blur, scroll and mouseenter are attached natively', () => {
  for (const name of ['focus', 'blur', 'scroll', 'mouseenter', 'mouseleave', 'change', 'submit']) {
    expect(DELEGATED.test(name), name).toBe(false);
  }
  for (const name of ['focus', 'blur', 'scroll', 'mouseenter']) {
    const el = mount<HTMLElement>('div');
    const spy = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const handler = vi.fn();
    addEventListener(el, name, handler, DELEGATED.test(name));
    expect(spy.mock.contexts).toEqual([el]);
    spy.mockRestore();
    fire(el, name, {});
    expect(handler).toHaveBeenCalledTimes(1);
  }
});

test('the delegated set is exactly the documented events', () => {
  const names =
    'beforeinput click contextmenu dblclick focusin focusout input keydown keyup mousedown mousemove mouseout mouseover mouseup pointerdown pointermove pointerout pointerover pointerup touchend touchmove touchstart';
  for (const name of names.split(' ')) {
    expect(DELEGATED.test(name), name).toBe(true);
    expect(DELEGATED.test(`${name}x`), name).toBe(false);
    expect(DELEGATED.test(`x${name}`), name).toBe(false);
  }
});

test('on: keeps the exact name, including dashes and capitals, and honours once/capture/passive', () => {
  const outer = mount<HTMLElement>('div');
  const inner = mount<HTMLElement>('div', outer);
  const named = vi.fn();
  addEventListener(outer, 'bs-Dialog-Close', named);
  fire(inner, 'bs-dialog-close');
  expect(named).not.toHaveBeenCalled();
  fire(inner, 'bs-Dialog-Close');
  expect(named).toHaveBeenCalledTimes(1);

  const order: string[] = [];
  addEventListener(inner, 'go', () => order.push('inner'));
  addEventListener(outer, 'go', { capture: true, handleEvent: () => order.push('capture') });
  fire(inner, 'go');
  expect(order).toEqual(['capture', 'inner']);

  const once = vi.fn();
  addEventListener(inner, 'once', { once: true, handleEvent: once });
  fire(inner, 'once');
  fire(inner, 'once');
  expect(once).toHaveBeenCalledTimes(1);

  addEventListener(inner, 'wheel', { passive: true, handleEvent: (e) => e.preventDefault() });
  expect(fire(inner, 'wheel').defaultPrevented).toBe(false);
});

test('listeners are removed when the owner is disposed', () => {
  const el = mount<HTMLElement>('div');
  const plain = vi.fn();
  const captured = vi.fn();
  const dispose = createRoot((d) => {
    addEventListener(el, 'ping', plain);
    addEventListener(el, 'ping', { capture: true, handleEvent: captured });
    return d;
  });
  fire(el, 'ping');
  dispose();
  fire(el, 'ping');
  expect(plain).toHaveBeenCalledTimes(1);
  expect(captured).toHaveBeenCalledTimes(1);
});

test('a missing handler does nothing', () => {
  delegateEvents(['click']);
  const button = mount();
  const dispose = createRoot((d) => {
    for (const handler of [undefined, null]) {
      addEventListener(button, 'click', handler as unknown as EventHandler, true);
      addEventListener(button, 'ping', handler as unknown as EventHandler);
    }
    return d;
  });
  button.click();
  fire(button, 'ping');
  dispose();
});

test('a handler is kept as it is, never read as a live value', () => {
  delegateEvents(['click']);
  const button = mount();
  const [count, setCount] = signal(0);
  const handler = vi.fn(() => count());
  const dispose = createRoot((d) => {
    addEventListener(button, 'click', handler, true);
    addEventListener(button, 'ping', handler);
    return d;
  });
  setCount(1);
  expect(handler).not.toHaveBeenCalled();
  dispose();
});

test('a handler that disposes its own row does not throw and the parent handler still runs', () => {
  delegateEvents(['click']);
  const list = mount<HTMLElement>('ul');
  const calls: string[] = [];
  addEventListener(list, 'click', () => calls.push('list'), true);
  const row = mount<HTMLElement>('li', list);
  const button = mount('button', row);
  createRoot((dispose) => {
    addEventListener(row, 'click', () => calls.push('row'), true);
    addEventListener(
      button,
      'click',
      () => {
        calls.push('button');
        dispose();
        row.remove();
      },
      true,
    );
    onCleanup(() => calls.push('disposed'));
  });
  button.click();
  expect(calls).toEqual(['button', 'disposed', 'row', 'list']);
  expect(list.children).toHaveLength(0);
});

test('an error thrown by a handler is reported as from any listener', () => {
  delegateEvents(['click']);
  const button = mount();
  const error = new Error('boom');
  const reported: unknown[] = [];
  const onError = (e: ErrorEvent) => {
    reported.push(e.error);
    e.preventDefault();
  };
  window.addEventListener('error', onError);
  addEventListener(
    button,
    'click',
    () => {
      throw error;
    },
    true,
  );
  // Browsers report it to window; happy-dom throws it from the dispatch.
  try {
    button.click();
  } catch (e) {
    reported.push(e);
  }
  window.removeEventListener('error', onError);
  expect(reported).toEqual([error]);
});

test('ref receives the element; a returned function runs on cleanup', () => {
  const el = mount<HTMLElement>('div');
  const cleanup = vi.fn();
  const ref = vi.fn(() => cleanup);
  let plain: Element | undefined;
  const dispose = createRoot((d) => {
    use(ref, el);
    use((e) => (plain = e), el);
    return d;
  });
  expect(ref).toHaveBeenCalledWith(el, undefined);
  expect(plain).toBe(el);
  expect(cleanup).not.toHaveBeenCalled();
  dispose();
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test('use runs the directive in the owner with a live argument', () => {
  const el = mount<HTMLElement>('div');
  const Theme = createContext('light');
  const [value, setValue] = signal('a');
  const seen: unknown[] = [];
  let runs = 0;
  const directive = (node: Element, arg: Accessor<string>) => {
    runs++;
    seen.push(node, useContext(Theme), arg());
    onCleanup(() => seen.push('clean'));
    seen.push(arg);
  };
  const dispose = createRoot((d) => {
    Theme.Provider({
      value: 'dark',
      get children() {
        use(directive, el, value);
        return null;
      },
    });
    return d;
  });
  expect(seen).toEqual([el, 'dark', 'a', value]);
  setValue('b');
  expect(runs).toBe(1); // the directive's own reads subscribe nothing
  expect((seen[3] as Accessor<string>)()).toBe('b');
  dispose();
  expect(seen.at(-1)).toBe('clean');
});

test('a throwing handler leaves no overrides on the event', () => {
  delegateEvents(['ping', 'click']);
  const button = mount();
  addEventListener(
    button,
    'click',
    () => {
      throw new Error('boom');
    },
    true,
  );
  const event = new MouseEvent('click', { bubbles: true });
  const onError = (e: ErrorEvent) => e.preventDefault();
  window.addEventListener('error', onError);
  // Browsers report the error to window; happy-dom throws it from the dispatch.
  try {
    button.dispatchEvent(event);
  } catch {}
  window.removeEventListener('error', onError);
  expect(Object.hasOwn(event, 'currentTarget')).toBe(false);
  expect(Object.hasOwn(event, 'target')).toBe(false);
});
