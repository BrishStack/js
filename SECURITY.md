# Security

This repository follows the BrishStack [security policy](https://github.com/BrishStack/.github/blob/main/SECURITY.md). In short:

- **Report privately.** Use GitHub's **Security → Report a vulnerability** on this repository, or email **security@brishstack.com**. Do not open a public issue, discussion or pull request.
- We acknowledge a report within **3 working days**, and confirm or rule out the problem, and agree a disclosure date with you, within **10 working days**.
- Fixes are released with a GitHub security advisory. You are credited unless you ask us not to be.
- Security fixes go to the latest `0.x` minor release. After 1.0, to the latest minor of the current and previous major versions. See [VERSIONING.md](VERSIONING.md).

## What is in scope here

The packages published from this repository: `@brishstack/signals`, `@brishstack/js`, `@brishstack/store`, `@brishstack/web` and `@brishstack/compiler`. Reports we especially want:

- **Script execution from data.** Markup built from untrusted data running script, through `html` templates, JSX, attribute and property spreading, `Dynamic`, or `Portal`. URL attributes and properties neutralise `javascript:`, `vbscript:`, and `data:` URLs to `#`, allowing only safe raster image `data:` URLs (`image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`, `image/x-icon`, `image/bmp`). The browser tests in [`packages/web/test/browser/safety.test.ts`](packages/web/test/browser/safety.test.ts) pin what is already covered, including that a spread cannot turn a link into a `javascript:` or `data:` URL.
- **Server rendering.** Output from `renderToString`, `renderToStringAsync` or `renderToStream` that lets data break out of its context (an element's text, an attribute value, a `<style>` or `<script>` body), and the data written for hydration.
- **The store.** Prototype pollution or unexpected writes through `store`, `produce`, `reconcile` or `persist`, for example from a parsed JSON payload. A `__proto__` key must stay an own data property.
- **The compiler.** Generated code that evaluates or emits something its input did not contain.
- **Release integrity.** Anything that would let someone publish, or alter, a package that did not come from this repository's release workflow.

## What is out of scope

- Content you write yourself and pass to an API that is documented to insert it as trusted markup. If a function says it inserts raw HTML, the caller is responsible for that HTML.
- Vulnerabilities in third-party dependencies of your own project.
- Issues that need an already-compromised machine, browser or build.
- Denial of service through input that is documented to be unbounded, such as rendering a list of ten million rows.

## How releases are protected

- After each package's first version, releases are published from `main` by GitHub Actions with npm Trusted Publishing (OIDC). No npm token is stored anywhere.
- Releases made by the release workflow carry an npm **provenance** attestation linking them to their source commit. The first version of a package is published by hand, without one, because npm only allows Trusted Publishing for a package that already exists; later releases have it.
- Workflows use only GitHub's own `actions/*` actions, no third-party ones.
- The packages have no runtime dependencies. The compiler has build-time dependencies (`@babel/core`, `@babel/plugin-transform-typescript`, `parse5`); none of it reaches the browser.
- Commits must be signed off under the Developer Certificate of Origin, and CI checks every commit in a pull request.
