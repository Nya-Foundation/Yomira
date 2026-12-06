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
fixtures. Covers are 250-pixel WebP images and reader pages are JPEGs, 1280
pixels wide by default, both drawn in the browser at startup, so loading and
decoding are part of what is measured. Over five fresh browser contexts it
measures:

1. The home screen up to the first loaded gallery image, timed inside the
   page.
2. 180 animation frames of gallery scrolling at 70 px per frame.
3. Offline-reader startup and 30 page turns at a brisk reading pace: the time
   to the decoded next page, and how long no page was on screen.
4. 180 frames of scrolling in continuous mode, then 5.2 seconds of idling.
5. JavaScript heap size before and after the reader sequence.

| Variable | Effect | Default |
| --- | --- | --- |
| `PROFILE_RUNS` | Number of browser contexts | 5 |
| `PROFILE_PAGE_WIDTH` | Reader page width in pixels; originals are often 2560 | 1280 |
| `PROFILE_CPU_THROTTLE` | Slows the page's main thread by this factor, as a stand-in for a slower device | 1 |

It writes `summary.json`, a `.cpuprofile` per run and a module-size report.
The storage benchmark compiles `src-tauri/src/download/den.rs` with
optimizations and times header reads and folder scans on temporary fixtures.
`artifacts/` is not tracked.

Compare runs on the same machine with nothing else building, keep the raw
samples, and compare distributions, not a single fast run.

## Reference measurements

### Desktop renderer, 2026-12-06

Linux x64, AMD Ryzen 9 7945HX, headless Chromium 151, 1440×900. Medians of
five runs, and of three for the throttled column.

| Measurement | Unthrottled | Main thread 6x slower |
| --- | ---: | ---: |
| Time to the first gallery image | 142 ms | 624 ms |
| Main-thread task time over the list scroll | 300 ms | 2,067 ms |
| List scroll frame gap, p95 | 17.7 ms | 31.4 ms |
| List scroll frames over 50 ms | 0 | 0 |
| Page turn to the decoded page, median | 31.8 ms | 30.8 ms |
| Page turn to the decoded page, p95 | 32.8 ms | 80.1 ms |
| Time with no page on screen per turn, p95 | 1.3 ms | 8.2 ms |
| Continuous-mode scroll frame gap, p95 | 17.2 ms | 20.0 ms |
| Requests during 5.2 s of idle offline reading | 0 | 0 |

JavaScript loaded before the first gallery image is 460,499 B. The list scroll
issued nine list requests for 225 galleries and ended with 39 gallery cards
mounted. With 2560-pixel pages, unthrottled, the page turn p95 rises to 49 ms
and the continuous-mode frame gap p95 to 33 ms.

The throttle slows scripting, style, layout and paint, not image decoding,
which runs on other threads. It is a rough guide to a slower device, not a
measurement of one.

What this workload has caught:

- A route loaded with `lazy` shows its fallback on first render, and React
  then holds the content back for 300 ms. The home page is imported directly
  for that reason; routes reached by navigation are not affected.
- A gallery card that re-renders with the grid makes every scroll tick cost a
  full row set. The card is memoized, which more than halved scripting time
  over the scroll.
- Inline SVG icons repeated in every card are expensive to paint and
  layerize. Drawing the rating as two tiled backgrounds instead of five icons
  cut main-thread time over the scroll by about a quarter.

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

### Native startup with a large library, 2026-12-06

Linux x64, AMD Ryzen 9 7945HX, release build, warm filesystem cache. Time the
main thread spends building application state before the window can paint,
with 400 finished galleries of 250 pages each and 30,000 cached images.

| Library | Before | After |
| --- | ---: | ---: |
| Empty, one run each | 1 ms | 2 ms |
| 100,000 downloaded pages, 30,000 cached images | 290–309 ms | 3–6 ms |

Startup used to count the files of every download and index the image cache.
It now reads one header per gallery and counts files only for unfinished
downloads. Finished galleries are counted on a background thread, which took
240–445 ms here, and the image cache is indexed by its first lookup. Neither
was measured on cold storage or on a phone, where a scan costs more.

### Download concurrency, 2026-12-06

Live site, signed out, one public gallery, 12 pages per run (2.0–2.8 MB),
wired connection with images arriving in well under half a second.

| Images downloaded at once | Run 1 | Run 2 |
| ---: | ---: | ---: |
| 1 | 7.9 s | 6.6 s |
| 4 | 6.2 s | 6.5 s |

Each page needs one paced site request, 500 ms apart, so 12 pages take at
least 6 s whatever the setting. Downloading several images at once only helps
when an image takes longer than that spacing, as on a slow connection or
proxy. That case was not measured.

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

- The desktop figures use synthetic IPC and locally served images. They
  exclude Tauri process startup, the real IPC bridge, network latency and GPU
  memory.
- Nothing has been measured on Windows (WebView2) or macOS (WKWebView).
- Nothing in the reader has been measured on a physical device.
- Heap samples include the query cache and do not establish long-session
  memory behavior.

Useful next measurements: packaged cold and warm startup, page turns with
realistic image sizes, a large library on slow or removable storage, and long
reader sessions with cache eviction.
