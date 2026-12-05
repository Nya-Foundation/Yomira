# Contributing to Yomira

Small, focused improvements are welcome. For a large feature or architectural
change, open an issue describing the user problem and proposed scope first.
The [roadmap](docs/ROADMAP.md) identifies unfinished workflows.

Search the open issues and pull requests first so work is not duplicated. A bug
report needs the steps, the expected and actual result, the platform and the
app version. Reproduce it with synthetic or public data where you can.

## Set up and verify

Follow the [README](README.md#development) and the per-platform
[build instructions](docs/BUILDS.md). Use Bun and commit its lockfile when
dependencies change. The Rust and Node versions are pinned in the repository.

Before submitting a pull request, run:

```sh
bun run check:repo
bun run build
bun run test:unit
bun run test:release
bunx playwright install chromium
bun run test:e2e
bun run check:csp
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

## Pull requests

- Keep each pull request to one concern. A fix and an unrelated feature are two
  pull requests, even when they touch the same screen.
- Fill in the template: what changed, why, how you checked it, and what remains
  limited. Say plainly what you could not test, such as a platform, a physical
  device or the live site. Reviewers plan their own testing around it.
- A bug fix comes with a regression test that fails without the fix.
- Check the real format of site markup or third-party data before writing a
  synthetic fixture. A fixture that encodes an assumption only tests the
  assumption.
- Include desktop and narrow-screen screenshots for visible UI changes, using
  the synthetic browser demo.
- Open a draft pull request for early feedback, keep the branch current with
  `main`, and leave "Allow edits from maintainers" enabled.
- Never submit account cookies, private galleries, signing keys,
  machine-specific Gradle files or build outputs.

## Code and design

Keep route coordination in pages, feature UI in its component directory,
typed IPC in the API modules, and network and filesystem work in Rust; see
[Architecture](docs/ARCHITECTURE.md).
Prefer a direct implementation over an abstraction with one caller. Preserve
persisted identifiers and schemas unless the change includes a migration.
Parser changes need representative synthetic fixtures, including failure cases.

Follow the [design system](docs/DESIGN_SYSTEM.md). Check keyboard focus, touch
targets, loading and error states, both themes and narrow viewports. Add or
update English and Chinese strings together.

## Commit messages

Use Conventional Commits for pull-request titles (and commits when not squash
merging): `fix(reader): restore swipe navigation`, `feat(search): add a filter`,
`docs: improve setup instructions`. Pull requests are squash-merged, so the
title becomes the commit and its line in the release notes.

Merging does not publish a release. Maintainers release the changes collected
on `main` together, and the titles decide the version: `fix` and `perf` call
for a patch, `feat` for a minor and a `BREAKING CHANGE:` footer for a major
release. Other types do not call for a release on their own. See
[Releasing](docs/RELEASING.md) for the complete process.

Contributions are accepted under the project's GPL-3.0-only license. Retain
existing third-party attribution and document the source and license of any
newly adapted code or assets.
