# Governance

How decisions are made in this repository, who can make them, and how that can change.

BrishStack is small, and this document describes it as it is, not as a larger project would be.

## Who runs the project

- **Maintainers** can merge pull requests, publish releases and change repository settings. Today there is **one maintainer**, [Amin Babu](https://github.com/aminbabu), who owns the BrishStack organisation. For anyone depending on these packages, that is a risk: if the maintainer is unavailable, releases stop. Adding maintainers is open (see below).
- **Contributors** are anyone who opens an issue, a discussion or a pull request.
- **Users** are everyone who installs a package. Their reports and questions shape the project as much as code does.

## How decisions are made

1. **Small changes** (a bug fix, a test, documentation) go through a pull request. A maintainer reviews and merges it once the checks pass.
2. **Changes to a public API, a default, or documented behaviour** start as an issue, so the design is discussed before code is written. Once a package is released, public APIs are hard to change: see [VERSIONING.md](VERSIONING.md).
3. **Project-wide decisions** (scope, packages, supported environments, release process, licence) are recorded in [DECISIONS.md](https://github.com/BrishStack/.github/blob/main/DECISIONS.md). Changing one is a pull request that edits that file and explains what changed and why.
4. **Disagreement** is settled by discussion on the issue or pull request. If there is no agreement, the maintainers decide, and write the reason down where the discussion happened. While there is a single maintainer, that person decides.

Decisions are made in public, on GitHub, in issues and pull requests. Private channels are used only for security reports and conduct reports.

## Contributions

- Setup, scripts, tests and the checks every pull request must pass are in [CONTRIBUTING.md](CONTRIBUTING.md).
- Every commit is signed off under the [Developer Certificate of Origin](https://developercertificate.org/). There is no contributor licence agreement. Contributions are accepted under the [MIT licence](LICENSE).
- The branches are `dev` (where work lands), `staging` and `main`. CI runs on every pull request and on every push to `main`, and a release is made from `main` only, after its CI run is green.

## Releases

Only a maintainer releases. A release needs a green CI run on `main` first, and the first publish of each package is done by hand with a hardware security key. Later releases are published by the release workflow using npm Trusted Publishing, so no npm token exists to leak. The steps are in [docs/releasing.md](docs/releasing.md).

## Becoming a maintainer

There is no fixed quota, and nobody is excluded. Maintainer access is offered to people who have, over a sustained period:

- contributed changes of good quality, with tests;
- reviewed other people's changes carefully and kindly;
- shown they understand the project's constraints: [the decisions](https://github.com/BrishStack/.github/blob/main/DECISIONS.md), the size and speed gates, and the compatibility policy.

An existing maintainer invites a candidate in the open, on an issue, and the other maintainers agree. A maintainer who stops being active, or who asks to step down, is moved to emeritus status; their access is removed.

## Conduct and security

- Everyone taking part follows the [Code of Conduct](https://github.com/BrishStack/.github/blob/main/CODE_OF_CONDUCT.md). Reports go to security@brishstack.com with "Conduct" at the start of the subject line, and are handled in confidence.
- Security problems are reported privately and never in public issues: see [SECURITY.md](SECURITY.md).

## Changing this document

By a pull request, discussed in the open. Anything that gives maintainers more power, or takes contributors' rights away, needs a clear reason in the pull request.
