# Architecture

The interface is a React application inside a Tauri webview. It never talks to
the network or the filesystem itself: every such operation is a typed command
handled in Rust. Extend the existing modules before adding a layer.

| Area | Responsibility |
| --- | --- |
| `src/pages/` | Route coordination, query state and return destinations |
| `src/components/` | Feature UI, shared layout and accessible primitives |
| `src/lib/api.ts`, `src/lib/api/` | Command exports, typed wrappers and error normalization |
| `src/lib/types.ts` | DTOs shared across the frontend |
| `src/lib/mock.ts`, `src/lib/mock/` | Browser-only demo data and persistence |
| `src-tauri/src/commands/` | IPC handlers and DTO adaptation |
| `src-tauri/src/core/` | HTTP client, DNS, cookies, models and HTML parsers |
| `src-tauri/src/db/` | SQLite persistence and migrations |
| `src-tauri/src/download/` | Download queue, page fetching, local files and offline reading |
| `src-tauri/src/tags/` | Tag dictionary download, lookup and suggestions |
| `src-tauri/gen/android/` | The maintained Android project |
| `src-tauri/Info.ios.plist` | iOS settings merged into the generated Xcode project |

## Contracts and persistence

- Add a frontend command to the matching `src/lib/api/` module and export it
  through `api.ts`. Implement and register the snake_case Rust command.
- Keep DTOs stable, or change every producer, fixture and consumer together.
- Only Rust opens the application database.
- The application identifier, the Android package name, `exviewer.db` and the
  `exviewer.*` browser storage keys date from before the rename. They are kept
  so existing installations keep their data. Changing one is a data migration.
- The demo data loads only outside Tauri. Native startup must not import it.
- The app lock keeps its PIN as a stretched hash in `lock.json`, with the count
  of wrong attempts beside it, and only Rust reads it. The lock screen is a
  modal dialog, so it sits above every other dialog and makes the page inert.
  Biometric unlock goes through `tauri-plugin-biometric`, which is built into
  the phone targets only. The lock hides the interface; it encrypts nothing.

## Offline reading

Downloaded galleries are readable from Downloads without the site.

- The reader uses what a download already stores: the gallery row in SQLite
  and the `.ehviewer` file in the gallery folder. There is no second copy of
  the images and no separate offline index.
- Saved pages are served from the download folder by the local image server.
  Only paths registered for a known gallery folder are served; other paths,
  traversal and links that leave the folder are rejected. Responses are not
  cached, so a restored or deleted file is seen on retry.
- A missing or unreadable page shows a retry action that checks the local file
  again. It never fetches the page from the site.
- Page files may use the four-digit names Yomira writes or the eight-digit
  names of the original EhViewer, as JPEG, PNG, GIF, WebP or AVIF. Empty files,
  directories and symbolic links do not count as saved pages. Availability is a
  file check, not a checksum; a file that fails to decode is reported in the
  reader.
- The online reader also prefers a saved page file over the network.
- The reading position is kept in browser storage and is lost when application
  data is cleared.
- Changing the download folder does not move existing galleries. Restore the
  previous folder to read them.
- Download metadata is written before a gallery enters the queue and replaced
  atomically. After a restart, finished galleries are checked on a background
  thread so the file count does not delay startup: one with pages missing
  becomes paused, and resuming fetches only the missing pages.
- A gallery downloaded as the site's archive keeps a hidden partial zip in its
  folder until the zip is complete. That file marks it as an archive download,
  so pausing, a failure or a restart continue the same zip with a range
  request, and the site does not charge again for an archive already paid
  for. The finished zip is unpacked into ordinary page files in archive order
  and deleted; the archive's image count replaces the listed page count.

## Generated and tracked files

- Both lockfiles, the logo master and the platform icons are tracked.
  `bun run gen:icons` regenerates the icons from `design/branding/yomira.svg`.
- The Android manifest, `MainActivity.kt`, Gradle scripts, wrapper and
  resources are tracked. Tauri regenerates machine-specific Gradle bindings,
  JNI libraries and Kotlin files, which nested `.gitignore` files exclude.
- `MainActivity.kt` gives the page a `YomiraAndroid` object for sharing, opening
  a browser, hiding the recent-apps preview and reading the link the app was
  opened with. `src/lib/android.ts` declares and uses the same functions.
- The README screenshots come from the demo. With `bun run dev` running,
  `node scripts/screenshots.mjs` recaptures all of them.
- Build output, environment files, signing keys and profiling traces are not
  tracked. `bun run check:repo` enforces this and checks links in the Markdown
  files.

## Verification

The checks are the ones listed in [CONTRIBUTING.md](../CONTRIBUTING.md): type
checks, unit and browser tests, release-tooling tests, the Content Security
Policy check, and Rust formatting, lints and tests. CI runs them as follows.

| Change | Checks | Platform builds |
| --- | --- | --- |
| Documentation only | Repository and link checks | No |
| Pull request touching only frontend sources, tests, documentation or the profiling scripts | Full | No |
| Any other pull request | Full | Yes |
| Push to `main` | Full | No; a release builds every platform |
| Manual CI run | Full | Yes |

Platform packages from a pull request or a manual run are unsigned and kept
as workflow artifacts for 14 days. Do not make the path-filtered workflows
required checks: GitHub leaves a skipped workflow pending.

The browser tests run against the demo data. They do not prove compatibility
with the live site, native packaging or behavior on a physical device, so
record those checks in the pull request.

### Content Security Policy

`bun run check:csp` serves the production build with the configured policy as
a response header and drives it in Chromium, failing on a violation or a blank
page. Chromium is the engine of WebView2. `bun run check:csp:webkit` runs the
same check in WebKitGTK, which Linux packages use. WKWebView on macOS has no
automated check; smoke-test a packaged build when the policy changes.

A packaged build adds a generated `script-src` to the configured policy:
`'self'` and one sha256 hash per inline script. To test that exact policy,
provoke a violation in a running build, read `originalPolicy` from the event
and pass it with `--policy-file`.

On Linux, IPC goes through WebKit message handlers, which `connect-src` does
not govern.
