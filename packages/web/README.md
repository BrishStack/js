<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# @brishstack/web

Draws BrishStack components in the browser and on a server. Start with this package.

[![npm version](https://img.shields.io/npm/v/@brishstack/web)](https://www.npmjs.com/package/@brishstack/web)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/web)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com) · [Get started](https://js.brishstack.com/docs/start) · [Reference](https://js.brishstack.com/docs/reference-web)

## Install

```sh
npm install @brishstack/web
```

It brings `@brishstack/js` and `@brishstack/signals` along. pnpm and Yarn want those named that your own code imports.

## Use

With `html` templates there is no build step:

```ts
import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';

const [count, setCount] = signal(0);
render(() => html`<button onClick=${() => setCount((n) => n + 1)}>${count}</button>`, document.body);
```

For JSX, add [`@brishstack/compiler`](https://www.npmjs.com/package/@brishstack/compiler): [Start](https://js.brishstack.com/docs/start) shows how. `@brishstack/web/server` draws [on a server](https://js.brishstack.com/docs/server).

## Part of BrishStack js

Five packages with one version: [`web`](https://www.npmjs.com/package/@brishstack/web), [`js`](https://www.npmjs.com/package/@brishstack/js), [`signals`](https://www.npmjs.com/package/@brishstack/signals), [`store`](https://www.npmjs.com/package/@brishstack/store) and [`compiler`](https://www.npmjs.com/package/@brishstack/compiler). Until `1.0.0`, a minor release may change the API.

[Get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) · [Report a security problem](https://github.com/BrishStack/js/blob/main/SECURITY.md) · [MIT license](https://github.com/BrishStack/js/blob/main/LICENSE)
