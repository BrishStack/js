<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# @brishstack/js

Components, lists, conditions and async data, for any renderer.

[![npm version](https://img.shields.io/npm/v/@brishstack/js)](https://www.npmjs.com/package/@brishstack/js)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/js)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com) · [Get started](https://js.brishstack.com/docs/start) · [Reference](https://js.brishstack.com/docs/reference)

## Install

To draw on a page, install [`@brishstack/web`](https://www.npmjs.com/package/@brishstack/web), which brings this package along. Alone:

```sh
npm install @brishstack/js
```

## Use

```tsx
import { For, signal } from '@brishstack/js';

export function Teas() {
  const [teas] = signal(['Assam', 'Darjeeling']);
  return <ul><For each={teas()}>{(tea) => <li>{tea}</li>}</For></ul>;
}
```

It also gives all of `@brishstack/signals`. `@brishstack/js/async` adds resources, `Suspense`, `ErrorBoundary` and `lazy`: see [async data](https://js.brishstack.com/docs/async).

## Part of BrishStack js

Five packages with one version: [`web`](https://www.npmjs.com/package/@brishstack/web), [`js`](https://www.npmjs.com/package/@brishstack/js), [`signals`](https://www.npmjs.com/package/@brishstack/signals), [`store`](https://www.npmjs.com/package/@brishstack/store) and [`compiler`](https://www.npmjs.com/package/@brishstack/compiler). Until `1.0.0`, a minor release may change the API.

[Get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) · [Report a security problem](https://github.com/BrishStack/js/blob/main/SECURITY.md) · [MIT license](https://github.com/BrishStack/js/blob/main/LICENSE)
