import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Portal, render } from '../../src/index.js';
import { signal } from '@brishstack/signals';
import { addEventListener, createComponent, delegateEvents } from '../../src/index.js';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.textContent = '';
});

function button(): HTMLButtonElement {
  const node = document.createElement('button');
  node.textContent = 'go';
  return node;
}

/** Place a Portal with `content` in a `<div>` inside a `<div>`, and log what delegated handlers see. */
function place(content: Node, mount?: () => Node | undefined) {
  delegateEvents(['click']);
  const outer = document.body.appendChild(document.createElement('div'));
  const box = outer.appendChild(document.createElement('div'));
  const seen: [string, unknown, unknown][] = [];
  dispose = render(
    () =>
      createComponent(Portal, {
        get mount() {
          return mount?.();
        },
        children: content,
      }),
    box,
  );
  for (const [name, node] of [
    ['box', box],
    ['outer', outer],
  ] as const) {
    addEventListener(node, 'click', (e) => seen.push([name, e.currentTarget, e.target]), true);
  }
  return { outer, box, seen };
}

test('a real click in a portal in the body reaches handlers where the Portal was placed', async () => {
  const go = button();
  const { outer, box, seen } = place(go);
  expect(go.parentNode!.parentNode).toBe(document.body);
  let current: unknown;
  addEventListener(go, 'click', (e) => (current = e.currentTarget), true);
  await userEvent.click(go);
  expect(current).toBe(go);
  expect(seen).toEqual([
    ['box', box, go],
    ['outer', outer, go],
  ]);
  dispose!();
  dispose = undefined;
  expect(go.isConnected).toBe(false);
});

test('a portal in a shadow root works and moves when mount changes', async () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const [target, setTarget] = signal<Node | undefined>(root);
  const go = button();
  const { box, outer, seen } = place(go, target);
  expect(go.getRootNode()).toBe(root);
  const onHost: unknown[] = [];
  addEventListener(host, 'click', () => onHost.push(1), true);
  await userEvent.click(go);
  // The shadow root is not on the way to where the Portal was placed: nothing is retargeted.
  expect(seen).toEqual([
    ['box', box, go],
    ['outer', outer, go],
  ]);
  expect(onHost).toEqual([]);
  setTarget(undefined);
  expect(go.getRootNode()).toBe(document);
  expect(root.childNodes.length).toBe(0);
  await userEvent.click(go);
  expect(seen.length).toBe(4);
});

test('a shadow root inside portal content still hides its target from handlers outside', async () => {
  const widget = document.createElement('div');
  const go = widget.attachShadow({ mode: 'open' }).appendChild(button());
  const { box, outer, seen } = place(widget);
  await userEvent.click(go);
  expect(seen).toEqual([
    ['box', box, widget],
    ['outer', outer, widget],
  ]);
});

test('a real click through nested portals follows each placement, and stopPropagation stops it', async () => {
  delegateEvents(['click']);
  const go = button();
  const inner = document.createElement('div');
  inner.append(createComponent(Portal, { children: go }) as Node);
  const { box, outer, seen } = place(inner);
  addEventListener(inner, 'click', (e) => seen.push(['inner', e.currentTarget, e.target]), true);
  await userEvent.click(go);
  expect(seen).toEqual([
    ['inner', inner, go],
    ['box', box, go],
    ['outer', outer, go],
  ]);
  addEventListener(inner, 'click', (e) => e.stopPropagation(), true);
  seen.length = 0;
  await userEvent.click(go);
  expect(seen).toEqual([]);
});

test('a form control or an id named like a host link does not freeze or double real clicks', async () => {
  delegateEvents(['click']);
  const outer = document.body.appendChild(document.createElement('div'));
  outer.innerHTML = '<form><input name="_$host"><button type="button">go</button></form><i id="_$host"></i>';
  const form = outer.firstChild as HTMLElement;
  const go = form.lastChild as HTMLElement;
  const calls: string[] = [];
  addEventListener(go, 'click', () => calls.push('button'), true);
  addEventListener(form, 'click', () => calls.push('form'), true);
  addEventListener(outer, 'click', () => calls.push('outer'), true);
  await userEvent.click(go);
  expect(calls).toEqual(['button', 'form', 'outer']);
});

test('portal content that holds its own marker does not loop on a real click', async () => {
  delegateEvents(['click']);
  const content = document.createElement('div');
  const go = content.appendChild(button());
  const calls: string[] = [];
  dispose = render(() => {
    content.append(createComponent(Portal, { children: content }) as Node);
    return null;
  }, document.body);
  addEventListener(go, 'click', () => calls.push('button'), true);
  addEventListener(content, 'click', () => calls.push('content'), true);
  await userEvent.click(go);
  expect(calls).toEqual(['button', 'content']);
});
