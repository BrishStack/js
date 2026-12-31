<img src="https://raw.githubusercontent.com/BrishStack/js/main/logo/js-icon.svg" alt="" width="72" height="72">

# @brishstack/compiler

Compiles JSX for BrishStack to direct DOM code, with a Vite plugin and a command.

[![npm version](https://img.shields.io/npm/v/@brishstack/compiler)](https://www.npmjs.com/package/@brishstack/compiler)
[![Checks](https://github.com/BrishStack/js/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BrishStack/js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@brishstack/compiler)](https://github.com/BrishStack/js/blob/main/LICENSE)

[Documentation](https://js.brishstack.com/docs/compiler) · [Get started](https://js.brishstack.com/docs/start)

## Install

```sh
npm install --save-dev @brishstack/compiler vite
```

## Use

```ts
// vite.config.ts
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [brishstack()] });
```

Without Vite, `npx bsc src --out-dir dist` compiles a folder. [The guide](https://js.brishstack.com/docs/compiler) has all options.

## Part of BrishStack js

Five packages with one version: [`web`](https://www.npmjs.com/package/@brishstack/web), [`js`](https://www.npmjs.com/package/@brishstack/js), [`signals`](https://www.npmjs.com/package/@brishstack/signals), [`store`](https://www.npmjs.com/package/@brishstack/store) and [`compiler`](https://www.npmjs.com/package/@brishstack/compiler). Until `1.0.0`, a minor release may change the API.

[Get help](https://github.com/BrishStack/.github/blob/main/SUPPORT.md) · [Report a security problem](https://github.com/BrishStack/js/blob/main/SECURITY.md) · [MIT license](https://github.com/BrishStack/js/blob/main/LICENSE)
