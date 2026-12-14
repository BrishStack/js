# The DOM layer

## Two ways to write markup

**`html` templates** run as they are, with no build step. **JSX** needs `@brishstack/compiler`, which is not released yet: until it is, use `html`.

```js
import { For, render, Show, signal } from '@brishstack/js';
import { html, live } from '@brishstack/js/html';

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
    ${Show(live({ when: () => names().length === 0 }, { children: html`<p>No names.</p>` }))}
  `,
  document.body,
);
```

## The rule in `html`: a function is live

A function in a slot is read again when what it reads changes: `${count}` or `${() => count() * 2}`. Anything else is written once. Event handlers, `ref` and `use:` are never treated as live.

- **Components get values, not functions.** `Show({ when: loggedIn })` would hand `Show` a function, which is always truthy. Use `live(reactive, rest)`: every accessor in `reactive` becomes a getter. In development, `when` or `each` given a function logs a warning.
- **A function property needs a wrapper.** A function in a plain attribute is read as an accessor. To set a property to a function, write `prop:format=${() => format}`.
- **Several roots come back as an array.** A template with one root element returns that element. With several roots, or a slot at the top level, it returns an array: use `render` or `insert`, not `element.append`.

Each template literal is parsed once, through a Trusted Types policy named `bs` where the browser has Trusted Types. Only the literal's own text is ever parsed as markup: values are inserted as text, nodes or attributes, and `html` throws if it is not called as a tagged template. A slot cannot be a tag name, an attribute name or part of a comment. SVG and MathML pieces that start below their root need the `svg` and `mathml` tags.

## Attributes and events

| Written | What it does |
|---|---|
| `class`, `classList`, `style` | A string; an object of booleans; a string or an object (with `--custom` properties) |
| `onClick` | Delegated: one listener per event type on the document. Events that do not bubble are attached to the element |
| `on:my-event` | A native listener with the exact name; `{ handleEvent, once, capture, passive }` sets options |
| `ref`, `use:name` | The element; a directive, or `[directive, argument]` |
| `prop:name`, `attr:name` | Force a property or an attribute |
| `...=${object}` | Spread an object of props |

Safety rules, the same for `html`, `spread` and compiled JSX:

- `href`, `src`, `action`, `formaction`, `xlink:href`, `data`, and SVG animation values neutralise `javascript:` and `vbscript:` URLs to `#`.
- No `on…` attribute is ever set from a string, and `srcdoc` is ignored unless written as `prop:srcdoc`.
- `innerHTML` is the one way to insert markup. In a spread it must be written `prop:innerHTML`, so that spreading untrusted data cannot inject HTML. Never pass user input to it.

## Components

`Show`, `Switch`/`Match`, `For`, `Index`, `Dynamic` and `Portal` come from `@brishstack/js`.

- **`For`** tracks rows by item (or by `key`): the item is plain, the index is a function. A keyed row keeps the item it was created with.
- **`Index`** tracks rows by position: the item is a function, the index a number.
- A function child that takes a parameter is the callback form: `children: (user) => user().name`.
- **`Portal`** mounts elsewhere (`document.body` by default). Context and delegated events still follow the component tree; `on:` listeners follow the DOM.

## Limits

- Delegated handlers do not run inside a closed shadow root. Content in another document needs `delegateEvents(names, doc)`.
- A delegated `stopPropagation` cannot stop a native listener on an ancestor, which has already run.
- Reordering a list keeps focus, but a `contenteditable` caret is reset, and focus deep inside a shadow root of a moved row is lost.
- Code outside the library must not move or remove the nodes an `insert` manages.
- Markup from users should be sanitised: an element named like a `document` method can still shadow it.

## For tools

`@brishstack/js/web` holds what compiled code calls: `template`, `insert`, `render`, `createComponent`, `spread`, the attribute, class and style helpers, `addEventListener`, `delegateEvents` and `use`. The names are a contract with the compiler, not with application code.
