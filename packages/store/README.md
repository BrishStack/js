<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# @brishstack/store

Stores for nested data: only what reads a changed part runs again.

[![npm version](https://img.shields.io/npm/v/@brishstack/store)](https://www.npmjs.com/package/@brishstack/store)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/store)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com/docs/store) · [Reference](https://js.brishstack.com/docs/reference-store)

## Install

```sh
npm install @brishstack/store
```

## Use

```ts
import { store } from '@brishstack/store';

const [state, setState] = store({ todos: [{ text: 'Write', done: false }] });

setState('todos', 0, 'done', true);
setState('todos', (todos) => [...todos, { text: 'Ship', done: false }]);
```

| Import | Adds |
| --- | --- |
| `@brishstack/store/define` | stores with actions, derived values and `reset` |
| `@brishstack/store/persist` | saving a store, and reading it back |
| `@brishstack/store/devtools` | a log of actions, with time travel |

## Part of BrishStack js

Five packages with one version: [`web`](https://www.npmjs.com/package/@brishstack/web), [`js`](https://www.npmjs.com/package/@brishstack/js), [`signals`](https://www.npmjs.com/package/@brishstack/signals), [`store`](https://www.npmjs.com/package/@brishstack/store) and [`compiler`](https://www.npmjs.com/package/@brishstack/compiler). Until `1.0.0`, a minor release may change the API.

[Get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) · [Report a security problem](https://github.com/BrishStack/js/blob/main/SECURITY.md) · [MIT license](https://github.com/BrishStack/js/blob/main/LICENSE)
