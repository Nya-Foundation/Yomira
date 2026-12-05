# Performance

The profiling tools in this repository and the reference numbers taken with
them. The numbers are not re-measured as the code changes: use them as a
baseline to reproduce against on your own machine, not as current performance.

## Profiling

With dependencies and Playwright's Chromium installed:

```sh
bun run build:profile
bun run profile:ui artifacts/performance/my-run-ui
bun run profile:storage artifacts/performance/my-run-storage.json
```

The UI runner serves the production build on a loopback port with fixed IPC
fixtures and measures, over five fresh browser contexts (`PROFILE_RUNS`
changes the count):

1. The home screen up to the first loaded gallery image, timed inside the
   page.
2. 180 animation frames of gallery scrolling at 70 px per frame.
3. Offline-reader startup, 30 page turns, a switch to continuous mode and
   5.2 seconds of idling.
4. JavaScript heap size before and after the reader sequence.

It writes `summary.json`, a `.cpuprofile` per run and a module-size report.
The storage benchmark compiles `src-tauri/src/download/den.rs` with
optimizations and times header reads and folder scans on temporary fixtures.
`artifacts/` is not tracked.

Compare runs on the same machine with nothing else building, keep the raw
samples, and compare distributions, not a single fast run.

## Reference measurements

### Desktop renderer, 2026-12-05

Linux x64, AMD Ryzen 9 7945HX, headless Chromium 151, 1440×900, no
throttling. Medians of five runs.

| Measurement | Result |
| --- | ---: |
| JavaScript loaded before the first gallery image | 455,868 B |
| Time to the first gallery image | 108 ms |
| Main-thread task time until then | 109 ms |
| Main-thread task time over the scroll | 525 ms |
| Scroll frame gap, p95 | 18.2 ms |
| Scroll frames over 50 ms | 0 |
| Page turn, p95, including decode and next frame | 16.2 ms |
| Requests during 5.2 s of idle offline reading | 0 |

The scroll issued nine list requests for 225 galleries and ended with 39
gallery cards mounted, so the virtualized grid stays bounded in this workload.

Two things this workload has caught:

- A route loaded with `lazy` shows its fallback on first render, and React
  then holds the content back for 300 ms. The home page is imported directly
  for that reason; routes reached by navigation are not affected.
- A gallery card that re-renders with the grid makes every scroll tick cost a
  full row set. The card is memoized, which more than halved scripting time
  over the scroll.

### Download storage, 2026-09-07

AMD Ryzen 7 9800X3D, warm filesystem cache.

| Stored pages | Header read | Full folder scan |
| ---: | ---: | ---: |
| 100 | 2.8 μs | 0.15 ms |
| 1,000 | 3.0 μs | 1.5 ms |
| 10,000 | 3.0 μs | 14.7 ms |

Header reads do not grow with the gallery because they skip the page-token
tail. A scan is proportional to folder size, which is why the reader scans
only the gallery being opened and never on a timer.

### Android tablet, 2026-11-08

Xiaomi Pad 5 Pro, Android 13, WebView 151, 1600×2560 at 2.25x, packaged debug
build, signed out, live home listing.

| Measurement | Result |
| --- | ---: |
| Activity launch, five cold starts | 227–243 ms, median 237 ms |
| Document start to first frame with content | 139 ms |
| Scroll frame gap, p50 | 16.7 ms |
| Scroll frame gap, p95 | 29.6 ms |
| Scroll frame gap, maximum | 36.4 ms |
| Scroll frames over 50 ms | 0 |
| JavaScript heap across the scroll | 10 MB, unchanged |

Measured over wireless `adb` through the Chrome DevTools protocol, with the
same scroll as the desktop run.

## Limits

- The desktop figures use synthetic IPC and SVG images. They exclude Tauri
  process startup, the real IPC bridge, network latency, native image decoding
  and GPU memory.
- Nothing has been measured on Windows (WebView2) or macOS (WKWebView).
- Page-turn latency with full-size images on a device is unmeasured.
- Heap samples include the query cache and do not establish long-session
  memory behavior.

Useful next measurements: packaged cold and warm startup, page turns with
realistic image sizes, a large library on slow or removable storage, and long
reader sessions with cache eviction.
