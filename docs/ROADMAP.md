# Roadmap

Planned work, grouped by area and roughly ordered by priority within each
group. What already ships is listed in the [README](../README.md). An item is
done when the workflow is usable from the interface, not when a table, parser
or command for it exists.

## Search and organization

- Saved searches that keep categories, rating and page limits, not only the
  keyword.
- Named online favorite collections, search within favorites, and batch move
  and delete.
- Local favorites.
- Search, status filter and sorting in Downloads.
- MyTags and site settings using the existing session.

## Reading

- Fullscreen and keep-awake.
- Two-page spreads, per-gallery settings, saving or sharing an image, and page
  bookmarks.
- One preload budget shared between the reader and downloads, aware of the
  image quota.
- Reading position in the database, shown in History and Downloads.

## Offline library

- Tags, comments and other details for downloaded galleries without the site.
- Image verification and repair for corrupted files.
- A native folder picker, and a safe way to move existing downloads when the
  folder changes.
- Background downloads on Android through a foreground service.

## Data and distribution

- Session storage in the operating system's keychain.
- Backup and import of application data, excluding credentials by default.
- Import of existing folders and archives, verified against real `.ehviewer`
  files from the original application.
- Installing an update from inside the application.
- Signed Windows and notarized macOS packages.
- iOS.

## Quality

- Native smoke tests on Windows, Linux and macOS for each release.
- An accessibility audit: contrast across tag and category colors, focus
  order, screen-reader announcements, large CJK text and touch targets.
- Measurements on real devices before performance claims; see
  [PERFORMANCE.md](PERFORMANCE.md).
