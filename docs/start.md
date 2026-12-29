# Start

From an empty folder to an app that runs, in about five minutes. To only have a look, open the [playground](https://docs.brishstack.com/playground): there is nothing to install.

> [!NOTE]
> The packages are not on npm yet. Until the first release, build them yourself: [Start with a small app](https://docs.brishstack.com/start#get-the-packages) shows how for js and css, and the others go the same way. All else on this page stays the same.

## 1. Make a project

You need Node 22.12 or newer.

```sh
mkdir tea && cd tea
npm init -y
npm pkg set type=module
```

Do you have a project already? See [below](#in-a-vite-project-you-have).

## 2. Install

```sh tab=npm
npm install @brishstack/web
npm install --save-dev @brishstack/compiler vite
```

```sh tab=pnpm
pnpm add @brishstack/js @brishstack/signals @brishstack/web
pnpm add --save-dev @brishstack/compiler vite
```

```sh tab=yarn
yarn add @brishstack/js @brishstack/signals @brishstack/web
yarn add --dev @brishstack/compiler vite
```

```sh tab=bun
bun add @brishstack/web
bun add --dev @brishstack/compiler vite
```

- `@brishstack/web` draws in the browser. It brings the two it is made with: `@brishstack/js` for components and `@brishstack/signals` for values that change. npm and Bun let your code use those too. pnpm and Yarn want each one named, so their commands are longer.
- The compiler and Vite are for JSX, while you work and build. They are not in the finished page. You can also do [without them](#without-a-build).

You need less than all of this? See [only one part](#only-one-part).

## 3. Write four small files

```ts vite.config.ts
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [brishstack()] });
```

```html index.html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tea</title>
  </head>
  <body>
    <main></main>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

```tsx src/main.tsx
import { render } from '@brishstack/web';
import { App } from './app.js';

render(() => <App />, document.querySelector('main')!);
```

```tsx src/app.tsx
import { signal } from '@brishstack/js';

export function App() {
  const [cups, setCups] = signal(1);

  return (
    <button type="button" onClick={() => setCups(cups() + 1)}>
      {cups()} cups of tea
    </button>
  );
}
```

## 4. Run it

```sh
npx vite
```

Open the address it prints, and press the button. Change a word in `src/app.tsx`, and the page shows it.

`import './app.js'` is right although the file is `app.tsx`: it is the name that the file has when it is built.

## What each file does

| File | |
| --- | --- |
| `index.html` | the page, with an empty place for the app |
| `src/main.tsx` | puts the app into that place |
| `src/app.tsx` | the app. You work here |
| `vite.config.ts` | lets Vite understand JSX |

`npx vite build` writes the finished app to `dist`. Any web server can send it.

## Types in your editor

With these two packages and one file, your editor finds mistakes while you type, and `npx tsc` finds them in the whole project:

```sh
npm install --save-dev @brishstack/tsconfig typescript
```

```json tsconfig.json
{
  "extends": "@brishstack/tsconfig",
  "compilerOptions": { "noEmit": true, "types": ["vite/client"] },
  "include": ["src"]
}
```

`vite/client` is there so that you can import CSS and pictures. The app runs without all of this. [More about types](typescript.md)

## In a Vite project you have

Install the same packages and add `brishstack()` to its `plugins`. With TypeScript, extend `@brishstack/tsconfig`, or set these two:

```json tsconfig.json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "@brishstack/js"
  }
}
```

One project cannot compile JSX for React and for BrishStack with the same settings. Keep them in two projects.

## Only one part

Each package also works without those above it. Take the first line that is enough:

| You want | Install | It brings |
| --- | --- | --- |
| values that change, and effects, with no page or with another framework | `@brishstack/signals` | nothing |
| a store with levels, also on a server | `@brishstack/store` | signals |
| components without a browser, for a renderer of your own | `@brishstack/js` | signals |
| a page in the browser, or HTML from a server | `@brishstack/web` | js and signals |

The first one in a file of its own, with nothing else installed:

```js count.js
import { effect, signal } from '@brishstack/signals';

const [cups, setCups] = signal(1);

effect(() => console.log(cups(), 'cups')); // 1 cups
setCups(2); // 2 cups
```

Run it with `node count.js`.

## Without a build

Write [`html` templates](dom.md) in place of JSX, and the browser runs your files as they are. It only has to know where the packages are:

```html index.html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <title>Tea</title>
  <main></main>
  <script type="importmap">
    {
      "imports": {
        "@brishstack/signals": "./node_modules/@brishstack/signals/dist/index.js",
        "@brishstack/signals/internal": "./node_modules/@brishstack/signals/dist/internal.js",
        "@brishstack/js": "./node_modules/@brishstack/js/dist/index.js",
        "@brishstack/js/internal": "./node_modules/@brishstack/js/dist/internal.js",
        "@brishstack/web": "./node_modules/@brishstack/web/dist/index.js",
        "@brishstack/web/html": "./node_modules/@brishstack/web/dist/html/index.js"
      }
    }
  </script>
  <script type="module">
    import { signal } from '@brishstack/js';
    import { render } from '@brishstack/web';
    import { html } from '@brishstack/web/html';

    const [cups, setCups] = signal(1);

    render(
      () => html`<button type="button" onClick=${() => setCups(cups() + 1)}>${cups} cups of tea</button>`,
      document.querySelector('main'),
    );
  </script>
</html>
```

The two `internal` entries are what the packages use themselves. Open the page from a web server, not as a file: browsers load modules only from a server.

## Add what you need

Each is a package of its own, and nothing of it is in your app until you install it.

| You want | Install | Guide |
| --- | --- | --- |
| styles by classes, such as `flex` and `p-4` | `npm install @brishstack/css` | [css](https://css.brishstack.com/docs/start) |
| finished components: dialogs, menus, tables | `npm install @brishstack/ui` | [ui](https://ui.brishstack.com/docs/start) |
| components that behave right, with a look of your own | `npm install @brishstack/primitives` | [primitives](https://primitives.brishstack.com/docs/start) |
| icons | `npm install @brishstack/icons` | [icons](https://icons.brishstack.com/docs/start) |
| more than one page, without a reload | `npm install @brishstack/router` | [router](https://router.brishstack.com/docs/start) |
| data with levels in one place, also saved in the browser | `npm install @brishstack/store` | [the store](store.md) |
| mistakes shown in your editor | `npm install --save-dev typescript` | [types](#types-in-your-editor) |

`@brishstack/ui` brings css, icons and primitives along. Do you use pnpm, Yarn or Bun? The Start page of each package has its command.

## Where to go now

Do you learn best by doing? The [tutorial](https://js.brishstack.com/tutorial) builds a small shop in twelve steps, with the code and its result beside the text.

Or read these four, in this order. Each takes some minutes, and its examples run on the page.

1. [Signals and components](index.md): the few functions you need every day.
2. [Thinking in signals](signals.md): what updates, and why.
3. [Components and props](components.md).
4. [Lists and conditions](lists.md).

You know another framework? Begin with [coming from React](https://docs.brishstack.com/from-react), or [from Solid or Vue](from-solid-or-vue.md). And when something does not do what you expect, look at [when the page does not change](not-updating.md).
