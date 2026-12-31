# Elements and attributes

What you write in JSX becomes real elements of the browser. This page says how attributes, events and elements work, how to do the same [without a build](#the-same-without-a-build), and what is safe.

```tsx live
import { signal } from '@brishstack/js';

export default () => {
  const [strong, setStrong] = signal(false);

  return (
    <button
      type="button"
      class="btn"
      style={{ 'font-weight': strong() ? 700 : 400 }}
      aria-pressed={strong() ? 'true' : 'false'}
      onClick={() => setStrong(!strong())}
    >
      {strong() ? 'Strong tea' : 'Light tea'}
    </button>
  );
};
```

Write names as in HTML: `class` and `for`, not `className`. Then there are four things to know:

- **Text in quotes is fixed, and brackets hold a value:** `class="btn"`, `title={name()}`. Only what calls a signal follows it.
- **`on` and the name of the event** listens to it: `onClick`, `onInput`, `onKeyDown`.
- **`true` writes an attribute without a value, and `false` or `undefined` leaves it out:** `disabled={busy()}`. Attributes that begin with `aria-` want the words `'true'` and `'false'`.
- **`ref` gives you the element,** when you need it itself: [an element in your hands](components.md#an-element-in-your-hands).

This is enough for most apps. What follows is to look things up.

## The same without a build

JSX is made ready by [the compiler](compiler.md). `html` templates do the same without one: the browser runs them as they stand. [Start](start.md#without-a-build) has a whole page of it. They work on a [server](server.md) too.

```js
import { For, Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';

const [names, setNames] = signal(['Ada', 'Grace']);
const [draft, setDraft] = signal('');

const add = () => {
  setNames([...names(), draft()]);
  setDraft('');
};

render(
  () => html`
    <input value=${draft} onInput=${(e) => setDraft(e.target.value)} />
    <button disabled=${() => draft() === ''} onClick=${add}>Add</button>
    <ul>${For(live({ each: names }, { children: (name) => html`<li>${name}</li>` }))}</ul>
    ${Show(live({ when: () => names().length === 0 }, { children: () => html`<p>No names.</p>` }))}
  `,
  document.body,
);
```

## The rule in `html`: a function is live

A function in a slot is read again when what it reads changes: `${count}` or `${() => count() * 2}`. Anything else is written once. Event handlers, `ref` and `use:` are never treated as live.

- **Components get values, not functions.** `Show({ when: loggedIn })` would hand `Show` a function, which is always truthy. Use `live(reactive, rest)`: every accessor in `reactive` becomes a getter. In development, `when` or `each` given a function logs a warning.
- **A function property needs a wrapper.** A function in a plain attribute is read as an accessor. To set a property to a function, write `prop:format=${() => format}`.
- **A live attribute is written only when its value changes** (`===`). A value the user or other code changed in the DOM is not restored until the template's value changes.
- **Several roots come back as an array.** A template with one root element returns that element. With several roots, or a slot at the top level, it returns an array: use `render` or `insert`, not `element.append`.

Each template literal is parsed once, through a Trusted Types policy named `bs` where the browser has Trusted Types. Only the literal's own text is ever parsed as markup: values are inserted as text, nodes or attributes, and `html` throws if it is not called as a tagged template. A slot cannot be a tag name, an attribute name or part of a comment. SVG and MathML pieces that start below their root need the `svg` and `mathml` tags.

## Attributes and events

| Written | What it does |
|---|---|
| `class`, `classList`, `style` | A string; an object of booleans; a string or an object (with `--custom` properties) |
| `onClick` | Delegated for the events listed below: one listener per event type on the document. Any other event is attached to the element |
| `on:my-event` | A native listener with the exact name; `{ handleEvent, once, capture, passive }` sets options |
| `ref`, `use:name` | The element; a directive, or `[directive, argument]` |
| `prop:name`, `attr:name` | Force a property or an attribute |
| `...=${object}` | Spread an object of props |

The delegated events are `beforeinput`, `click`, `contextmenu`, `dblclick`, `focusin`, `focusout`, `input`, `keydown`, `keyup`, `mousedown`, `mousemove`, `mouseout`, `mouseover`, `mouseup`, `pointerdown`, `pointermove`, `pointerout`, `pointerover`, `pointerup`, `touchend`, `touchmove` and `touchstart`. `change`, `submit`, `wheel`, `scroll`, `focus`, the `drag` events and all others get a listener on the element, whether they bubble or not.

Safety rules, the same for `html`, `spread` and compiled JSX:

- `href`, `src`, `action`, `formaction`, `xlink:href`, `data`, and SVG animation values neutralise `javascript:` and `vbscript:` URLs to `#`, or to `about:blank` for `src` and `data`. A link's `protocol` property cannot be set to either scheme.
- No `on…` attribute is ever set from a string, and `srcdoc` is ignored unless written as `prop:srcdoc`.
- Markup is parsed only where your code names the property: `prop:innerHTML=${…}` (or `prop:outerHTML`, `prop:srcdoc`) written in an `html` literal, `innerHTML={…}` in compiled JSX, or a call to `setProp`. Never pass user input to these.
- A spread (`...=`, `spread`, and so `Dynamic`) never parses markup: it ignores `prop:innerHTML`, `prop:outerHTML` and `prop:srcdoc`, in any case, because the object may come from data. A plain `innerHTML` key is only an attribute.
- `Dynamic` never creates a `<script>` element, so a tag name from data cannot run code.
- `template()` parses its argument as markup: give it only literal or compiler-written text. A Content-Security-Policy that allows the `bs` Trusted Types policy trusts whoever calls it.

An unchanged value is not written again. An option list that is rebuilt under an unchanged `<select value>` therefore falls back to its first option: make the value depend on the options' identity, or set it again.

## Components

`Show`, `Switch`/`Match`, `For` and `Index` come from `@brishstack/js`; `Dynamic` and `Portal` from `@brishstack/web`.

- **`For`** tracks rows by item (or by `key`): the item is plain, the index is a function. A keyed row keeps the item it was created with.
- **`Index`** tracks rows by position: the item is a function, the index a number.
- A function child that takes a parameter is the callback form: `children: (user) => user().name`. A function that declares no plain parameter, such as `(v = x) => …` or `(...args) => …`, is read as a live value instead.
- **`children` or `fallback` that create components or effects must be functions**: ``children: () => html`<p>${name}</p>` ``. A value written directly is created at once, also while it is hidden: a `Portal` written that way inside a closed `Show` mounts anyway.
- A live slot (`${() => …}`) and a function child run tracked. A component called directly in one is created again whenever something its body reads changes: render it with `Dynamic`, or call it with `createComponent` from `@brishstack/web` (also inside `Show`: `children: () => createComponent(Profile, props)`).
- **`Portal`** mounts elsewhere (`document.body` by default). Context and delegated events still follow the component tree; `on:` listeners follow the DOM.

## Limits

- Delegated handlers do not run inside a closed shadow root. Content in another document needs `delegateEvents(names, doc)`.
- A delegated `stopPropagation` cannot stop a native listener on an ancestor, which has already run.
- Reordering a list keeps focus, but a `contenteditable` caret is reset, and focus deep inside a shadow root of a moved row is lost.
- Code outside the library must not move or remove the nodes an `insert` manages.
- Markup from users should be sanitised: an element named like a `document` method can still shadow it.
- A delegated handler that throws stops the walk: delegated handlers on its ancestors do not run for that event.
- Chrome makes touch listeners on the document passive, so `preventDefault()` does nothing in a delegated `onTouchStart` or `onTouchMove`. Use `on:touchmove` with `{ handleEvent, passive: false }`.
- In `html`, `class` and `classList` on one element can wipe each other: a change of `class` replaces the whole attribute. Use one of them for the live part.
- In a spread, `class` and `className` are the same attribute, and `onClick` and `onclick` the same handler: removing one clears the other.
- A name that starts with `on` is an event, never an attribute (`online`, `attr:onclick`): as an attribute it is dropped.
- `html` needs the template's own frozen strings. A compiler that down-levels tagged templates to an unfrozen array (TypeScript targeting ES5, for one) is rejected.

## For tools

`@brishstack/web` holds what compiled code calls: `template`, `insert`, `render`, `createComponent`, `spread`, the attribute, class and style helpers, `addEventListener`, `delegateEvents` and `use`. The names are a contract with the compiler, not with application code. `template(html, namespace, true)` clones with `document.importNode`, which markup with custom elements needs: they are then upgraded before their properties are set.

For editors, `checkTemplate(strings)` from `@brishstack/web/tooling` says which `${…}` of a template `html` would refuse: `{ slot, message }`, or `null`. Give it the texts around the slots. It needs no page. A slot in a `<template>` inside the template is not seen.
