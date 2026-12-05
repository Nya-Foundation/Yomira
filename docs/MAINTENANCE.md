# Architecture and maintenance

Yomira separates presentation, IPC contracts and native work. Extend the
existing domain modules before introducing another layer.

| Area | Responsibility |
| --- | --- |
| `src/pages/` | Route coordination, query state and return destinations |
| `src/components/` | Feature UI; shared layout and accessible primitives |
| `src/lib/api.ts`, `src/lib/api/` | Public command exports, typed wrappers and error normalization |
| `src/lib/types.ts` | DTOs shared across frontend consumers |
| `src/lib/mock.ts`, `src/lib/mock/` | Lazy browser-only demo fixtures and persistence |
| `src-tauri/src/commands/` | Tauri IPC handlers and DTO adaptation |
| `src-tauri/src/core/` | Client transport, DNS, cookies, models and HTML parsers |
| `src-tauri/src/db/` | SQLite persistence and migrations |
| `src-tauri/src/download/` | Persistent queue, spider, local files and offline reading |
| `src-tauri/src/tags/` | Translation database parsing, refresh and suggestions |
| `src-tauri/gen/android/` | Maintained Gradle project and Android back integration |

## Contracts and persistence

Add new frontend commands to the appropriate `api/` module and export them
through `api.ts`. Implement and register the matching snake_case Rust command.
Keep public DTOs stable, or update every producer, fixture and consumer together.
Only Rust opens the application database.

The application identifier, Android package name, `exviewer.db`, and legacy
browser storage keys preserve compatibility with existing installs. Renaming
them is a data migration, not branding cleanup.

Browser fixtures load dynamically outside Tauri. Native startup must not load
demo galleries or browser persistence helpers. Download events invalidate
reader metadata; idle polling is intentionally absent.

## Generated files

Commit both dependency lockfiles, the logo master and platform icon resources.
`bun run gen:icons` refreshes the icons. Keep the Android manifest,
`MainActivity.kt`, Gradle scripts, wrapper and resources under version control.
Tauri regenerates machine-specific Gradle bindings, JNI libraries and generated
Kotlin files; nested `.gitignore` files exclude them.

Build caches, local artifacts, environment files, signing keys and profiling
traces do not belong in Git. Reproducible profiling summaries under
`docs/performance/` are intentional documentation.

## Verification

CI runs TypeScript, frontend unit and browser tests, release-tooling tests,
the Content Security Policy check, Rust formatting, Clippy and Rust tests.
Platform jobs compile installable bundles for pull requests that change more
than frontend sources and tests, and for every release. These do not prove
live-site compatibility or physical-device behavior. Use synthetic regression fixtures
and record native manual checks separately.

`bun run check:csp` serves the production build with the configured policy as
a real response header and drives it in Chromium, failing on any violation or
blank screen. Chromium is WebView2's engine; `bun run check:csp:webkit` covers
WebKitGTK, which is what Linux ships. WKWebView still needs a packaged smoke
test when the policy changes.

A packaged build serves the configured policy plus a generated `script-src`
holding `'self'` and one sha256 hash per inline script — 40 of them at the time
of writing. That `'self'` is why the route chunks load, and why no script tag
carries a nonce. To test the real string rather than the configured one,
provoke a violation in a running build, read `originalPolicy` off the event,
and pass the result with `--policy-file`.

The WebKitGTK check wants no devtools and no visible window: the page reports
its own findings over HTTP, so an offscreen webview is enough. A screenshot
would prove nothing, because the window does not paint without a GPU. Measured
on WebKitGTK 2.52.6: unhashed inline scripts and `eval` are blocked, sha256 and
`'self'` sources are honored, and a cross-origin fetch is blocked by
`connect-src`. `connect-src` does not govern IPC on Linux, though, which goes
through WebKit message handlers.

Performance profiling is separate from correctness gates because host load
affects timing. See [PERFORMANCE.md](PERFORMANCE.md) for the fixed workload
and measurement limits.
