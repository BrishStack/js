# @brishstack/web

## 0.1.2

### Patch Changes

- 1e8c75e: A shorter README, with the guides at https://js.brishstack.com.
- Updated dependencies [1e8c75e]
  - @brishstack/signals@0.1.2
  - @brishstack/js@0.1.2
  - @brishstack/compiler@0.1.2

## 0.1.1

### Patch Changes

- A blocked address in `src` or `data`, such as `<iframe src>`, becomes `about:blank` and no longer `#`, which loaded the page inside itself.
- @brishstack/compiler@0.1.1
  - @brishstack/js@0.1.1
  - @brishstack/signals@0.1.1

## 0.1.0

### Minor Changes

- dee8ea6: First release: the reactive engine, components and control flow, async resources with `Suspense` and error boundaries, stores with persistence and devtools, the DOM renderer with `html` templates, and the JSX compiler. Server rendering to HTML (`@brishstack/web/server`, for `html` templates and JSX), streaming SSR (`renderToStream`), hydration of JSX and opt-in `html` templates (`{ hydrate: true }`) that keeps what was typed, chosen and focused before it ran, and resource values sent with the page (`resource(fetcher, { key })`). For editors, `checkTemplate` from `@brishstack/web/tooling` finds the `${…}` that `html` would refuse.
  
  Libraries can bring files for a server (`brishstack-server` in `exports`, made with `bsc --generate server`), and `hydrate` keeps the elements of `Dynamic`.

### Patch Changes

- Updated dependencies [dee8ea6]
  - @brishstack/signals@0.1.0
  - @brishstack/js@0.1.0
  - @brishstack/compiler@0.1.0
