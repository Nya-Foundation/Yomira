<p align="center">
  <img src="public/yomira.svg" width="88" height="88" alt="Yomira logo" />
</p>
<h1 align="center">Yomira</h1>
<p align="center">A considered space for browsing and reading.</p>
<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a>
</p>
<p align="center">
  <a href="https://github.com/Nya-Foundation/Yomira/releases">Downloads</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Yomira is an unofficial E-Hentai / ExHentai client for Android, iOS, Windows,
Linux and macOS, built with Rust, Tauri 2 and React. It follows the gallery workflows
of [Ehviewer_CN_SXJ](https://github.com/xiaojieonly/Ehviewer_CN_SXJ) in an
interface that works with touch, keyboard and mouse.

Yomira is not affiliated with E-Hentai or the EhViewer maintainers. The
services it connects to contain adult material; use is restricted to adults of
legal age in their jurisdiction.

## Features

- **Browse.** Home, Popular, Watched and Toplist; grid and list layouts;
  category, rating and page-count filters; image search, tag autocomplete and
  saved searches. The galleries you are partway through wait at the top.
- **Galleries.** Tags, previews, ratings, comments, searchable online favorites
  with notes, newer and previous versions, torrents and archive downloads. Tags
  can be shown in Chinese. Right-click or hold a card or a tag for its actions.
- **Links.** A gallery link opens in Yomira from the search box, the command
  palette, a comment and, on Android, when shared from another application.
  To have Android 12 or later open tapped links in Yomira, allow them under
  *Open by default* in the app's system settings.
- **Read.** Paged and continuous modes, right-to-left reading, fit to page or
  width, fullscreen, zoom and pan, configurable preloading and a saved reading
  position.
- **Download.** A persistent queue with pause, resume, retry, labels, search
  and sorting, page by page or as the site's archive for GP or credits. Saved
  pages open without the network, including galleries that are only partly
  downloaded. Your GP and credits show on the account page.
- **Personalize.** Light, dark and system themes, English and Chinese, display scale
  and density, history, and blocking by title, uploader or tag.
- **Lock.** An optional PIN on opening the app and on returning to it, with
  fingerprint or face unlock on phones. Android's recent-apps list shows no
  preview while a PIN is set.
- **Network.** Proxy, DNS over HTTPS, built-in and custom hosts, image
  resolution and a size-limited image cache.

Local favorites, MyTags editing, backup and import, and iOS are not available
yet. See the [roadmap](docs/ROADMAP.md).

## Screenshots

The screenshots show the built-in demo, which uses synthetic galleries and
original artwork. They contain no account data and no images from the service.

![Gallery list on desktop](docs/screenshots/gallery-list.png)

<p align="center">
  <img src="docs/screenshots/gallery-detail.png" width="49%" alt="Gallery page" />
  <img src="docs/screenshots/reader.png" width="49%" alt="Reader" />
</p>
<p align="center">
  <img src="docs/screenshots/gallery-list-mobile.png" width="280" alt="Gallery list on a phone" />
  <img src="docs/screenshots/settings-light-mobile.png" width="280" alt="Settings in the light theme" />
</p>

## Install

Download a package from [GitHub Releases](https://github.com/Nya-Foundation/Yomira/releases).
Each release includes a `SHA256SUMS` file.

| Platform | Package | Notes |
| --- | --- | --- |
| Android 7.0+ | Universal APK (ARM64, ARMv7) | Signed |
| iOS 14+ | `.ipa` | Unsigned; install with AltStore, SideStore or TrollStore |
| Windows x64 | `.exe` installer | Unsigned; SmartScreen may warn |
| Linux x64 | `.deb`, `.AppImage` | Built on Ubuntu 22.04 |
| macOS | `.dmg` for Apple Silicon and for Intel | Unsigned and not notarized; Gatekeeper blocks the first launch |

Yomira tells you when a newer release is published but does not install it.
Install the new release over the existing one; your data is kept.

## Development

Install [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/),
Rust 1.92.0, Node.js 24.10 or later in the 24.x series, and Bun 1.2.18.

```sh
git clone https://github.com/Nya-Foundation/Yomira.git
cd Yomira
bun install --frozen-lockfile
bun run tauri dev
```

`bun run dev` serves the interface in a browser with synthetic data, which is
enough for most frontend work. Networking, downloads and sign-in need the Tauri
application.

```sh
bun run build        # type checks and the production frontend
bun run test:unit    # frontend unit tests
bun run test:e2e     # browser tests; run `bunx playwright install chromium` once
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

## Documentation

| Document | Contents |
| --- | --- |
| [Contributing](CONTRIBUTING.md) | Workflow, required checks and pull-request rules |
| [Architecture](docs/ARCHITECTURE.md) | Code layout, IPC contracts, storage and verification |
| [Design system](docs/DESIGN_SYSTEM.md) | Tokens, layout and interaction rules |
| [Building](docs/BUILDS.md) | Per-platform builds and Android signing |
| [Releasing](docs/RELEASING.md) | How a release is cut and what it publishes |
| [Performance](docs/PERFORMANCE.md) | Profiling tools and reference measurements |
| [Roadmap](docs/ROADMAP.md) | Planned work |

## Data and privacy

Application data stays in the platform's application directory. The session is
stored there in `cookies.json`, readable only by the current user. Yomira has
no analytics or telemetry. It connects to the gallery service and its image
servers, to jsDelivr or GitHub for the tag dictionary, to GitHub once a day to check
for a newer release (this can be turned off) and, when DNS over HTTPS is
enabled, to the DNS resolver.

The app lock keeps other people out of the interface. It does not encrypt
downloads or the database, and a forgotten PIN is reset only by clearing the
application's data.

Do not include cookies or personal galleries in issue reports.

## Credits and license

Yomira builds on the work of **xiaojieonly and the Ehviewer_CN_SXJ
contributors** and of **Hippo Seven and the original EhViewer contributors**.
The parsers, URL construction, client behavior and parts of the download and
tag handling were adapted into Rust from that work. Tag translations come from
[EhTagTranslation](https://github.com/EhTagTranslation/Database).

Yomira is distributed under **GPL-3.0-only**. Upstream Apache-2.0 portions keep
their original terms and attribution. See [LICENSE](LICENSE), [NOTICE](NOTICE)
and [Third-party notices](THIRD_PARTY_NOTICES.md).
