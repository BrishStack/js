# Releasing

The five packages share one version number and are released together. npm cannot unpublish a
version after 72 hours, and a version number is never used twice.

## Before any release

The latest CI run on `main` is green in every job. A release is never pushed on a red or partial run.

## The first release (0.1.0)

npm allows Trusted Publishing only for a package that exists, so the first version of each package is
published by hand, from a terminal, with your security key.

1. `npm run version-packages`, then commit the result with `git commit -s` and push. Wait for CI.
2. Make the repository public on GitHub. **This cannot be taken back in practice**: the history can
   be copied at once. It must be public before the next step, so that the package pages can link to it.
3. From a clean checkout of that commit:

   ```sh
   npm ci && npm run build && npm run check:packed
   npm login
   for p in signals core store web compiler; do
     npm publish --workspace packages/$p --access public --provenance=false
   done
   ```

4. Let CI publish from now on, for each of `@brishstack/signals`, `js`, `store`, `web`, `compiler`:

   ```sh
   npm trust github @brishstack/signals --file release.yml --repository BrishStack/js --allow-publish
   npm access set mfa=publish @brishstack/signals
   ```

   A trust connection stays "pending" until a workflow publishes with it, and lapses if none does
   within about two days: release a patch version soon to confirm it, or set it up when you next
   release.
5. `git tag v0.1.0 && git push origin v0.1.0`.

## Every release after that

1. Each pull request that changes a package adds a changeset (`npm run changeset`).
2. `npm run version-packages`, commit with sign-off, push to `main`.
3. When CI passes, the release workflow publishes what is new and tags it. The changelog becomes the release notes on GitHub.
