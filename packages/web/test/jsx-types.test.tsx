// Type checks only (`npm run typecheck`): vitest does not run this file and nothing emits it.
// `tsconfig.json` maps `@brishstack/js/jsx-runtime` to the source, so no build is needed.
// biome-ignore-all lint/a11y: these elements exist to be type-checked, not to be used.
import type { JSX } from '@brishstack/js/jsx-runtime';
import type { JSX as DevJSX } from '@brishstack/js/jsx-dev-runtime';
import { expectTypeOf } from 'vitest';
import { createContext, For, Index, Match, Show, Switch } from '@brishstack/js';
import { Dynamic, Portal } from '../src/index.js';
import type { Context as EngineContext } from '@brishstack/signals';
import type { Component, Renderable } from '@brishstack/js';

// The engine names no renderer types; the public `createContext` adds them back for JSX.
expectTypeOf<ReturnType<EngineContext<string>['Provider']>>().toEqualTypeOf<unknown>();
const Tone = createContext('light');
expectTypeOf(<Tone.Provider value="dark">x</Tone.Provider>).toEqualTypeOf<JSX.Element>();
expectTypeOf(<Show when={true}>x</Show>).toEqualTypeOf<JSX.Element>();
// @ts-expect-error a plain object cannot be rendered
export const notRenderable: Renderable = {};

expectTypeOf<JSX.Element>().toEqualTypeOf<Renderable>();
expectTypeOf<DevJSX.Element>().toEqualTypeOf<Renderable>();

declare const on: boolean;
declare const items: { id: number; text: string }[];
declare const user: { name: string } | undefined;

export const html = (
  <>
    <div class="a" onClick={(e) => e.currentTarget.blur()} />
    <div
      id="x"
      class={on && 'on'}
      className="b"
      classList={{ active: on }}
      style={{ color: 'red', 'padding-top': 0, '--gap': '1px', top: on && '1px' }}
      tabindex={0}
      hidden={on}
      title={undefined}
      data-id={1}
      aria-expanded={on ? 'true' : 'false'}
      contenteditable="true"
    >
      text {1} {on && <span style="color: red">yes</span>} {items.map((item) => item.text)}
    </div>
    <input
      type="checkbox"
      value="v"
      checked={on}
      disabled={false}
      maxlength={3}
      onInput={(e) => expectTypeOf(e.currentTarget).toEqualTypeOf<EventTarget & HTMLInputElement>()}
      onKeyDown={(e) => expectTypeOf(e.key).toEqualTypeOf<string>()}
      onFocusIn={(e) => expectTypeOf(e.relatedTarget).toEqualTypeOf<EventTarget | null>()}
    />
    <a href="/x" target="_blank" rel="noopener" onDblClick={(e) => e.currentTarget.href} />
    <label for="x">l</label>
    <select value="a" multiple={false}>
      <option value="a" selected>
        A
      </option>
    </select>
    <button type="button" popovertarget="p" onClick={{ handleEvent: (e) => e.clientX, once: true }} />
    <video src="v.mp4" controls muted onTimeUpdate={(e) => e.currentTarget.currentTime} />
  </>
);

export const directives = (
  <div
    ref={(el) => expectTypeOf(el).toEqualTypeOf<HTMLDivElement>()}
    on:click={(e) => {
      e.currentTarget.blur();
      expectTypeOf(e.clientX).toEqualTypeOf<number>();
    }}
    on:bs-dialog-close={(e: CustomEvent<{ reason: string }>) => e.detail.reason}
    on:Loaded={{ handleEvent: (e: Event) => e.type, passive: true, capture: true }}
    use:focus
    use:tooltip={() => 'tip'}
    prop:innerHTML="<b></b>"
    prop:custom={{ any: 'value' }}
    attr:part="a"
    attr:hidden={on}
  />
);

declare const box: { current?: HTMLInputElement | null };
export const refs = <input ref={box} />;

export const svgAndMathML = (
  <>
    <svg viewBox="0 0 10 10" width={10} aria-hidden="true" onClick={(e) => e.currentTarget.viewBox}>
      <path d="M0 0h10" fill="none" stroke="red" stroke-width={2} />
      <circle cx={1} cy={1} r="1" />
      <use xlink:href="#a" href="#a" />
      <a href="#b">
        <text x={0} y={0} text-anchor="middle">
          t
        </text>
      </a>
      <foreignObject>
        <div />
      </foreignObject>
    </svg>
    <math display="block">
      <mrow>
        <mi mathvariant="normal">x</mi>
        <mo stretchy="false">=</mo>
        <mfrac linethickness={0}>
          <mn>1</mn>
          <mn>2</mn>
        </mfrac>
      </mrow>
    </math>
  </>
);

const Label: Component<{ text: string; children?: Renderable }> = (props) => [props.text, props.children];
const Theme = createContext('light');

export const components = (
  <>
    <Label text="a">
      <b />
      {'b'}
    </Label>
    <Show when={user} fallback={<p />}>
      {(u) => <b>{u().name}</b>}
    </Show>
    <For each={items} key={(item) => item.id}>
      {(item, i) => (
        <li>
          {item.text}
          {i()}
        </li>
      )}
    </For>
    <Index each={items}>{(item, i) => <li>{item().text + i}</li>}</Index>
    <Switch fallback="none">
      <Match when={user}>{(u) => u().name}</Match>
    </Switch>
    <Portal mount={document.body}>
      <p />
    </Portal>
    <Dynamic component="div" class="a" />
    <Dynamic component={Label} text="a" />
    <Theme.Provider value="dark">
      <Label text="a" />
    </Theme.Provider>
  </>
);

declare const markup: string;
export const innerHtml = (
  <>
    <div innerHTML={markup} />
    <svg innerHTML={markup} />
    <math innerHTML={markup} />
  </>
);

export const bare = (
  <>
    <a href="/f" download />
    <a href="/f" download="name" />
    <img src="i" alt="" crossorigin />
    <video crossorigin controlslist="nodownload" disableremoteplayback />
    <audio disableremoteplayback controlslist="nodownload" />
    <div popover />
    <div contenteditable />
    <div id={1} />
    <input type="file" webkitdirectory />
    <svg version="1.1" focusable="false" xml:space="preserve">
      <mask mask-type="alpha" />
      <animate attributeType="XML" />
    </svg>
  </>
);

declare const tag: 'a' | 'button';
declare const anyTag: string;
declare const either: Component<{ text: string }> | string;
declare const maybe: 'div' | null | undefined;

export const dynamic = (
  <>
    <Dynamic
      component="div"
      class="a"
      onClick={(e) => expectTypeOf(e.currentTarget).toEqualTypeOf<EventTarget & HTMLDivElement>()}
      ref={(el) => expectTypeOf(el).toEqualTypeOf<HTMLDivElement>()}
    >
      text
    </Dynamic>
    <Dynamic component="input" value="v" onInput={(e) => e.currentTarget.value} />
    <Dynamic
      component={tag}
      href="/x"
      type="button"
      onClick={(e) =>
        expectTypeOf(e.currentTarget).toEqualTypeOf<EventTarget & (HTMLAnchorElement | HTMLButtonElement)>()
      }
      ref={(el) => expectTypeOf(el).toEqualTypeOf<HTMLAnchorElement | HTMLButtonElement>()}
    />
    <Dynamic component={maybe} title="t" />
    <Dynamic component={null} />
    <Dynamic component={Label} text="a" />
    <Dynamic component={anyTag} anything={1} />
    <Dynamic component="my-element" anything={1} />
    <Dynamic component={either} text="a" />
  </>
);

export const mistakes = (
  <>
    {/* @ts-expect-error unknown attribute */}
    <input colour="red" />
    {/* @ts-expect-error a handler for another kind of event */}
    <div onClick={(e: KeyboardEvent) => e.key} />
    {/* @ts-expect-error event handlers are functions, not strings */}
    <div onClick="run()" />
    {/* @ts-expect-error an attribute of another element */}
    <div href="/x" />
    {/* @ts-expect-error attributes take values, not accessors */}
    <input value={() => 'a'} />
    {/* @ts-expect-error `false` would remove the attribute: write 'false' */}
    <div aria-hidden={false} />
    {/* @ts-expect-error not an element */}
    <dvi />
    {/* @ts-expect-error an object is not renderable */}
    <div>{{ a: 1 }}</div>
    {/* @ts-expect-error a missing component prop */}
    <Label />
    {/* @ts-expect-error the wrong context value */}
    <Theme.Provider value={1} />
    {/* @ts-expect-error `undefined` would be written as text */}
    <div innerHTML={undefined} />
    {/* @ts-expect-error an unknown attribute on a Dynamic tag */}
    <Dynamic component="div" colour="x" />
    {/* @ts-expect-error an unknown attribute on a union of Dynamic tags */}
    <Dynamic component={tag} colour="x" />
    {/* @ts-expect-error a handler for another kind of event */}
    <Dynamic component="div" onClick={(e: KeyboardEvent) => e.key} />
    {/* @ts-expect-error `Dynamic` sets attributes and never parses markup */}
    <Dynamic component="div" innerHTML={markup} />
    {/* @ts-expect-error a missing prop of a Dynamic component */}
    <Dynamic component={Label} />
    {/* @ts-expect-error a wrong prop of a Dynamic component */}
    <Dynamic component={Label} text={1} />
    {/* @ts-expect-error a bare attribute that takes text */}
    <div title />
  </>
);
