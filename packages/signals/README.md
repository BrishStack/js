<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# @brishstack/signals

Values that change, and code that follows them: signals, memos and effects. No dependencies.

[![npm version](https://img.shields.io/npm/v/@brishstack/signals)](https://www.npmjs.com/package/@brishstack/signals)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/signals)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com/docs/signals) · [Reference](https://js.brishstack.com/docs/reference)

## Install

```sh
npm install @brishstack/signals
```

## Use

```ts
import { effect, memo, signal } from '@brishstack/signals';

const [count, setCount] = signal(1);
const double = memo(() => count() * 2);

effect(() => console.log(double())); // writes 2
setCount(5); // writes 10
```

It works in the browser and in Node, with no page and no framework. To build pages with it, use [`@brishstack/web`](https://www.npmjs.com/package/@brishstack/web).

## Part of BrishStack js

Five packages with one version: [`web`](https://www.npmjs.com/package/@brishstack/web), [`js`](https://www.npmjs.com/package/@brishstack/js), [`signals`](https://www.npmjs.com/package/@brishstack/signals), [`store`](https://www.npmjs.com/package/@brishstack/store) and [`compiler`](https://www.npmjs.com/package/@brishstack/compiler). Until `1.0.0`, a minor release may change the API.

[Get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) · [Report a security problem](https://github.com/BrishStack/js/blob/main/SECURITY.md) · [MIT license](https://github.com/BrishStack/js/blob/main/LICENSE)
