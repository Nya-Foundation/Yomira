# Building

Use the pinned Rust toolchain, Node.js 24.10 or later in the 24.x series and
Bun 1.2.18. Install [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/)
for the build host, then run `bun install --frozen-lockfile`.

Every package build regenerates the icons from `design/branding/yomira.svg`,
builds the frontend and bundles the license files.

## Windows x64

Build on Windows with the Visual Studio C++ build tools, Rust MSVC and
WebView2. From WSL, use a separate Windows checkout and toolchain.

```powershell
bun run tauri build --target x86_64-pc-windows-msvc --bundles nsis -- --locked
```

The installer is in
`src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`. It installs
WebView2 when missing; the standalone `yomira.exe` needs it present. Builds
are not Authenticode-signed.

## Linux x64

CI builds on Ubuntu 22.04 to keep the glibc requirement low. On Ubuntu:

```sh
sudo apt-get install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libfuse2
bun run tauri build --target x86_64-unknown-linux-gnu --bundles deb,appimage -- --locked
```

Packages are in `src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/`.
Whether the AppImage runs depends on the distribution and its graphics stack.

## macOS

Install the Xcode command-line tools and build each architecture on a matching
host:

```sh
# Apple Silicon; use x86_64-apple-darwin for Intel.
rustup target add aarch64-apple-darwin
bun run tauri build --target aarch64-apple-darwin --bundles dmg -- --locked
```

The disk image is in the target's `release/bundle/dmg/`. Builds are unsigned
and not notarized, so Gatekeeper blocks the first launch.

## Android

The Android project in `src-tauri/gen/android/` is maintained by hand. Do not
run `tauri android init` over it: the manifest, the network security resources
and `MainActivity.kt` contain application-specific changes.

Install JDK 21, Android SDK platform 36, build-tools 35.0.0 and 36.0.0, and
NDK 28.2.13676358. Set `JAVA_HOME` and `ANDROID_HOME`.

```sh
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
rustup target add aarch64-linux-android armv7-linux-androideabi
bun run tauri android build --apk --target aarch64 armv7 --ci -- --locked
```

The result is
`src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`,
for ARM64 and ARMv7, minimum API 24 (Android 7.0), target API 36.

If a Rust cache from another checkout leaves the Kotlin bindings missing,
clean the Android artifacts of `tauri` and `wry` and rebuild. CI does this
after restoring its cache.

```sh
cargo clean --manifest-path src-tauri/Cargo.toml --release --target aarch64-linux-android -p tauri -p wry
cargo clean --manifest-path src-tauri/Cargo.toml --release --target armv7-linux-androideabi -p tauri -p wry
```

### Signing

Android does not install an unsigned APK. To sign one, set these environment
variables from a private secret store and run
`bash scripts/release/sign-android.sh`:

- `ANDROID_KEYSTORE_BASE64`: a base64-encoded PKCS12 or JKS keystore.
- `ANDROID_KEY_ALIAS`: the alias in the keystore.
- `ANDROID_KEYSTORE_PASSWORD`: the keystore password.
- `ANDROID_KEY_PASSWORD`: the key password.

The script aligns the APK for 16 KB pages, signs it, verifies the signature
and alignment, and writes the result to `release-assets/`. The key is written
only to a temporary directory that is removed on exit.

Android accepts an update only when it is signed with the same key as the
installed application. A build signed with your own key does not update an
official release, and the reverse.

### Identifiers and network policy

The Android application ID is `dev.tauri_exviewer` and the desktop identifier
is `dev.tauri-exviewer`. Both are kept from before the rename so existing
installations keep their data.

The release manifest permits cleartext HTTP only for the bundled application
origin and the loopback image server. Requests to the site go through the Rust
HTTPS client. A debug-only resource permits LAN addresses for development.

## iOS

Build on macOS with Xcode and XcodeGen. The Xcode project in
`src-tauri/gen/apple/` is generated and not tracked; put iOS settings in
`src-tauri/Info.ios.plist`, which the CLI merges into it.

```sh
brew install xcodegen
rustup target add aarch64-apple-ios
bun run tauri ios init --ci
bun run tauri ios build --target aarch64 --no-sign --ci -- --locked
```

The unsigned package is `src-tauri/gen/apple/build/arm64/Yomira.ipa`, for
iOS 14 and later. iOS installs it only after it is signed on the way in, for
example by AltStore or SideStore with a free Apple ID, which must re-sign it
every 7 days. iOS suspends the app shortly after it leaves the screen, so
downloads continue only while Yomira is open.

## CI builds

CI builds every platform for pull requests that change more than frontend
sources and tests, for manual CI runs and for releases; see
[Architecture](ARCHITECTURE.md#verification). Packages from pull requests and
manual runs are unsigned workflow artifacts, so the Android one cannot be
installed. Only a [release](RELEASING.md) signs the APK.

A green build does not replace a device check. Before announcing a release,
check installation, startup, sign-in, list paging, reading by swipe and by
keyboard, offline reading and that existing data survives the upgrade.
