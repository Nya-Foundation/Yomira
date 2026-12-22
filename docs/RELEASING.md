# Releasing

Merging a pull request never publishes anything. Changes collect on `main`
until a maintainer cuts a release, which publishes all of them under one
version.

## Cutting a release

1. Wait for CI to pass on the tip of `main`, and hold further merges until the
   release finishes.
2. Optionally preview the version with `bun run release:plan`. It is a dry run
   and needs access to the GitHub repository.
3. Run the **Release** workflow on `main` from the Actions tab, or with
   `gh workflow run release.yml --ref main`.

When nothing since the last tag calls for a version, the run reports that no
release is needed and ends. A run started from another branch is skipped.

## Version policy

[semantic-release](https://github.com/semantic-release/semantic-release) reads
the Conventional Commits on `main` since the previous `v*` tag. The largest
change decides the version: several fixes and one feature make one minor
release.

| Commit | Release |
| --- | --- |
| `fix: ...`, `perf: ...` | Patch |
| `feat: ...` | Minor |
| `BREAKING CHANGE: ...` footer | Major |
| `docs`, `chore`, `refactor`, `test`, `ci` | None on their own |

Pull requests are squash-merged, so the pull-request title is the commit that
counts. Minor and patch numbers must stay within 0–999 to fit Android's
version code. There are no prerelease channels.

## What a run does

1. Plans the next version without publishing, and stops if Android signing is
   not configured.
2. Runs the full checks.
3. Builds Windows x64, Linux x64, macOS ARM64, macOS x64, Android ARM and iOS ARM64 from
   the tip of `main`, stamping the planned version into `package.json`,
   `Cargo.toml`, `Cargo.lock` and `tauri.conf.json`.
4. Signs and verifies the Android APK. The key exists only in a temporary
   directory during signing and is never available to pull-request builds.
5. Checks that `main` still points at the tested commit, recomputes the
   version, and rejects missing, empty or unexpected packages.
6. Commits the version change with `[skip ci]`, tags it, and publishes six
   packages and `SHA256SUMS` to GitHub Releases with notes generated from the
   commits.

Releases are serialized and never cancelled. If `main` advances during a run,
the run stops before publishing; run it again once `main` has settled.

Desktop packages are not signed, and there is no store upload or iOS build.
The application checks once a day whether a newer release exists, by reading
where `releases/latest` redirects, and links to it; it does not install it.

## Repository configuration

- Actions secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`,
  `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_PASSWORD`. See
  [Android signing](BUILDS.md#android).
- Actions variable `RELEASE_ENABLED` set to `true`. Without it the Release
  workflow does nothing.
- The release job's `GITHUB_TOKEN` needs to write repository contents. If
  `main` is protected, allow the release bot to push its version commit. Never
  give write credentials to pull-request workflows.
- Third-party Actions are pinned to commit SHAs, and Dependabot proposes
  updates to those pins monthly.

## Android signing identity

Release APKs are signed with an RSA-4096 certificate whose SHA-256 fingerprint
is:

```text
f8f48add1dec22298d055e320ae37a1d8c28948b07c81d1011d9069aea978447
```

Compare an APK's signer with `apksigner verify --print-certs <apk>`. The
keystore and its passwords are kept outside the repository. Back the keystore
up: Android accepts an update only from the same signing identity, so a lost
key means users must uninstall, losing their data, before installing a build
signed with a new one.

## Recovery

- A failed check or build publishes nothing. Fix it and run the workflow again.
- A failure during upload can leave a tag or a partial release, because
  publication is not transactional. Inspect the release before retrying, and
  attach the already built and verified files to that same release.
- Never delete or move a published tag. For a bad release, fix the problem and
  publish a new version.

`bun run test:release` checks version synchronization and the
incomplete-release failure cases locally.
