# Versioning and stability

What a version number promises, what counts as the public API, and how things change.

## Semantic versioning

The packages follow [Semantic Versioning 2.0](https://semver.org/).

| Package | Versioned |
| --- | --- |
| `@brishstack/signals`, `@brishstack/js`, `@brishstack/store`, `@brishstack/web`, `@brishstack/compiler` | **Together**: all five always have the same version number and are released at the same time |
| `@brishstack/css`, `@brishstack/tsconfig` | Each on its own, from its own repository |

Use the same version of all five `js` packages. The compiler generates code that calls helpers in `@brishstack/web`, and `web`, `js` and `store` share one copy of the reactive engine, so mixed versions are not supported. Each of them asks for exactly its own version of `@brishstack/signals`, so with equal versions an application holds one copy; loading a second copy prints a warning.

## Before 1.0

Every package starts at `0.1.0`. While a package is on `0.x`:

- a **minor** release (`0.2.0`) may contain breaking changes, and each one is listed in the changelog;
- a **patch** release (`0.1.1`) contains fixes only and never breaks the public API.

Pin an exact version, or a `~` range, while on `0.x`.

A package reaches `1.0.0` when it meets the conditions in [DECISIONS.md](https://github.com/BrishStack/.github/blob/main/DECISIONS.md) (decision 16): written in TypeScript with types checked in CI, passing browser tests in Chromium, Firefox and WebKit, documented on the docs site, and used by BrishCore in production for at least a month.

## From 1.0

| Change | Release |
| --- | --- |
| Bug fix, performance improvement, no API change | patch |
| New export, new optional prop or option | minor |
| Removing or renaming an export or prop, changing a default, changing documented behaviour | major |

## What the public API is

Public, and covered by the rules above:

- Everything exported from a package's documented entry points: `@brishstack/signals`; `@brishstack/js`, `@brishstack/js/async` and `@brishstack/js/jsx-runtime`; `@brishstack/store`, `/persist`, `/define` and `/devtools`; `@brishstack/web`, `/html`, `/server` and `/hydrate`; and `@brishstack/compiler`'s plugins (`/vite`, `/rollup`, `/esbuild`, `/bun`) and its `bsc` command.
- The TypeScript types of those exports.
- Behaviour that the documentation describes, including error cases the docs name.
- The JSX configuration in `@brishstack/tsconfig`.

Not public, and free to change in any release:

- The `internal` entries (`@brishstack/signals/internal` and `@brishstack/js/internal`) and anything else not documented. The packages in this repository use them; nothing outside it should.
- The exact JavaScript the compiler generates, and the names of the helpers it calls. Only the behaviour of the compiled program is stable.
- Warnings and error message wording (the fact that a mistake is reported is stable; the text is not).
- Anything only available under the `development` export condition.
- Bundle sizes. They are held to the limits in CI, but a size is not a promise.
- Benchmark results.

## Deprecation

After 1.0, a feature is removed only through these steps:

1. It is marked deprecated in a **minor** release: the changelog says so, the types carry `@deprecated`, and the `development` build warns when it is used. The replacement is documented in the same release.
2. It stays working for at least one more minor release.
3. It is removed in the next **major** release, with a migration note.

On `0.x`, a removal can happen in any minor release; it is still listed in the changelog.

## Supported versions

Security fixes are given to the latest `0.x` minor release, and after 1.0 to the latest minor release of the current and of the previous major version. See [SECURITY.md](SECURITY.md). Other fixes go into the next release of the current line; there are no long-term-support branches.

## Changelogs and releases

- Every pull request that affects users adds a [changeset](https://github.com/changesets/changesets) that chooses the bump and describes the change. The bump rules are in [CONTRIBUTING.md](CONTRIBUTING.md).
- A maintainer runs `npm run version-packages`, which writes the version and the changelog; the result is committed with a sign-off.
- Releases are published from `main`, after CI is green, with npm provenance (apart from each package's first version, which is published by hand), so each package links to the exact commit it was built from. The process is in [docs/releasing.md](docs/releasing.md).
- A version number is never reused, and a published version is not replaced. A bad release is fixed with a new patch release and the old one is marked deprecated on npm.
